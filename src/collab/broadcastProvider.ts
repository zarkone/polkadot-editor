import * as Y from "yjs";
import {
    Awareness,
    encodeAwarenessUpdate,
    applyAwarenessUpdate,
    removeAwarenessStates,
} from "y-protocols/awareness";

type Msg =
    | { t: "update"; u: Uint8Array }
    | { t: "awareness"; u: Uint8Array }
    | { t: "query" };

/**
 * A minimal Yjs provider that syncs a doc across same-origin browser tabs via
 * BroadcastChannel — zero network, zero server. Its only job is to prove the
 * editor ⇄ Yjs ⇄ awareness plumbing (multi-cursor, conflict-free merges) works
 * end-to-end before we add the network.
 *
 * The Statement-Store/WebRTC provider (next phase) implements the SAME shape —
 * a `.awareness` plus a kept-in-sync `Y.Doc` — so swapping transports is a
 * one-line change in App.tsx.
 */
export class BroadcastProvider {
    readonly awareness: Awareness;
    private bc: BroadcastChannel;
    private doc: Y.Doc;

    constructor(roomName: string, doc: Y.Doc) {
        this.doc = doc;
        this.awareness = new Awareness(doc);
        this.bc = new BroadcastChannel(`cbe:${roomName}`);
        this.bc.onmessage = (e) => this.onMessage(e.data as Msg);

        doc.on("update", this.onDocUpdate);
        this.awareness.on("update", this.onAwarenessUpdate);

        // Ask any already-open tabs for their current state.
        this.post({ t: "query" });
        window.addEventListener("beforeunload", this.destroy);
    }

    private onDocUpdate = (update: Uint8Array, origin: unknown) => {
        if (origin === this) return; // don't echo updates we applied from a peer
        this.post({ t: "update", u: update });
    };

    private onAwarenessUpdate = (
        changes: { added: number[]; updated: number[]; removed: number[] },
        origin: unknown,
    ) => {
        if (origin === this) return;
        const changed = changes.added.concat(changes.updated, changes.removed);
        this.post({ t: "awareness", u: encodeAwarenessUpdate(this.awareness, changed) });
    };

    private onMessage(msg: Msg) {
        if (msg.t === "update") {
            Y.applyUpdate(this.doc, msg.u, this);
        } else if (msg.t === "awareness") {
            applyAwarenessUpdate(this.awareness, msg.u, this);
        } else if (msg.t === "query") {
            // A tab just joined — hand it our full doc state + our presence.
            this.post({ t: "update", u: Y.encodeStateAsUpdate(this.doc) });
            this.post({
                t: "awareness",
                u: encodeAwarenessUpdate(this.awareness, [this.doc.clientID]),
            });
        }
    }

    private post(msg: Msg) {
        this.bc.postMessage(msg);
    }

    destroy = () => {
        removeAwarenessStates(this.awareness, [this.doc.clientID], "destroy");
        this.doc.off("update", this.onDocUpdate);
        this.awareness.off("update", this.onAwarenessUpdate);
        this.bc.close();
        window.removeEventListener("beforeunload", this.destroy);
    };
}
