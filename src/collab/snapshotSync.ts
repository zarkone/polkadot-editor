import * as Y from "yjs";
import type { BusEnvelope, DocBus } from "./docBus";
import type { BlobStore } from "./blobStore";
import { hl } from "./mergeHighlight";

/**
 * Syncs a Yjs doc via snapshot *pointers*:
 *  - local edits → (debounced) upload full state to the BlobStore → broadcast its CID
 *  - inbound CID → announce (ghost) → fetch blob → merge (highlight) → settle
 *
 * The bus carries only tiny pointers; the document blobs live in the BlobStore
 * (Bulletin). Yjs merges are conflict-free, so concurrent snapshots converge.
 */
export class SnapshotSync {
    private doc: Y.Doc;
    private bus: DocBus;
    private blobs: BlobStore;
    private self: string;
    private inst = Math.random().toString(36).slice(2, 10); // unique per window
    private knownInsts = new Set<string>(); // peer instances we've greeted
    private timer: number | undefined;
    private prevHead: number | undefined;
    private dirty = false;
    private contributors = new Set<string>();

    /** When true, save automatically `autosaveDelayMs` after edits stop. */
    autosave = false;
    autosaveDelayMs = 5000;

    /** Returns the local editor's current cursor head (set by App). */
    getCursor?: () => number;
    onContributors?: (list: string[]) => void;
    /** Fires when there are/aren't unsaved local edits. */
    onDirty?: (dirty: boolean) => void;
    /** A peer's snapshot pointer arrived; their blob is being fetched. */
    onIncoming?: (from: string) => void;
    /** A peer's snapshot finished merging (or failed) — stop showing "syncing". */
    onSettled?: (from: string) => void;

    constructor(doc: Y.Doc, bus: DocBus, blobs: BlobStore) {
        this.doc = doc;
        this.bus = bus;
        this.blobs = blobs;
        this.self = bus.selfAddress;
        this.contributors.add(this.self);

        doc.on("update", this.onLocalUpdate);
        bus.subscribe(this.onEnvelope);
        bus.send({ from: this.self, t: "hello", inst: this.inst });
        window.addEventListener("beforeunload", this.destroy);
    }

    private onLocalUpdate = (_update: Uint8Array, origin: unknown) => {
        if (origin === this) return; // a merge we applied — don't re-snapshot
        this.markDirty(true);
        if (this.autosave) this.scheduleSnapshot();
    };

    private scheduleSnapshot() {
        window.clearTimeout(this.timer);
        this.timer = window.setTimeout(() => void this.save(), this.autosaveDelayMs);
    }

    /** Publish the current state now (a "Save"). No-op if nothing changed. */
    async save(): Promise<void> {
        window.clearTimeout(this.timer);
        if (!this.dirty) return;
        await this.publishSnapshot(false); // throws if the pointer can't be sent
        this.markDirty(false); // only mark clean once it actually went out
    }

    setAutosave(on: boolean) {
        this.autosave = on;
        if (on && this.dirty) this.scheduleSnapshot();
        else if (!on) window.clearTimeout(this.timer);
    }

    private markDirty(d: boolean) {
        if (this.dirty === d) return;
        this.dirty = d;
        this.onDirty?.(d);
    }

    private async publishSnapshot(bulk: boolean) {
        const head = this.getCursor?.() ?? 0;
        const anchor = bulk ? head : this.prevHead ?? head;
        const state = Y.encodeStateAsUpdate(this.doc);
        console.log("[sync] publishing snapshot, bulk=", bulk, "bytes=", state.length);
        const cid = await this.blobs.put(state);
        console.log("[sync] blob stored → cid", cid.slice(0, 12));
        await this.bus.send({
            from: this.self,
            t: "snapshot",
            inst: this.inst,
            cid,
            pos: head,
            anchor,
            ...(bulk ? { b: 1 as const } : {}),
        });
        console.log("[sync] pointer sent");
        if (!bulk) this.prevHead = head;
    }

    private onEnvelope = async (env: BusEnvelope) => {
        if (env.inst && env.inst === this.inst) return; // our own echoed statement
        this.addContributor(env.from); // contributors are account-based (for the UI)

        if (env.t === "hello") {
            // Greet back ONCE per peer INSTANCE (so two windows of one account
            // still sync, and the handshake terminates). New instance → reply +
            // hand over our current state for catch-up.
            const inst = env.inst ?? env.from;
            if (!this.knownInsts.has(inst)) {
                this.knownInsts.add(inst);
                this.bus.send({ from: this.self, t: "hello", inst: this.inst });
                void this.publishSnapshot(true);
            }
            return;
        }

        if (env.t === "snapshot" && env.cid) {
            if (env.inst) this.knownInsts.add(env.inst);
            const bulk = env.b === 1;
            console.log("[sync] snapshot pointer from", env.from.slice(0, 8), "bulk=", bulk, "→ fetching", env.cid.slice(0, 14));

            // Stage 1 — announced: ghost at the sender's reported cursor.
            if (!bulk) {
                hl.incoming.set(env.from, env.pos ?? 0);
                this.onIncoming?.(env.from);
            }

            // Stage 2 — fetch the blob from the store (Bulletin).
            const bytes = await this.blobs.get(env.cid);
            console.log("[sync] fetched blob:", bytes ? `${bytes.length}B` : "NULL");

            // Stage 3 — land it, highlighting the sender's typed range.
            hl.incoming.delete(env.from);
            if (bytes) {
                if (!bulk) {
                    const a = env.anchor ?? env.pos ?? 0;
                    const p = env.pos ?? a;
                    hl.merge = { address: env.from, from: Math.min(a, p), to: Math.max(a, p) };
                }
                Y.applyUpdate(this.doc, bytes, this);
                console.log("[sync] ✓ merged from", env.from.slice(0, 8));
            }
            this.onSettled?.(env.from);
        }
    };

    private addContributor(address: string): boolean {
        if (this.contributors.has(address)) return false;
        this.contributors.add(address);
        this.onContributors?.([...this.contributors]);
        return true;
    }

    destroy = () => {
        window.clearTimeout(this.timer);
        this.doc.off("update", this.onLocalUpdate);
        this.bus.destroy();
        window.removeEventListener("beforeunload", this.destroy);
    };
}
