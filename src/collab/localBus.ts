import type { BusEnvelope, DocBus } from "./docBus";

const CHANNEL = "cbe:the-document";
const LS_KEY = "cbe-bus";

type Wire = BusEnvelope & { _id: string };

/**
 * Local DocBus for same-machine testing. Publishes over BOTH BroadcastChannel
 * and the localStorage "storage" event, deduping by message id. The two are
 * independent cross-tab mechanisms — if one is blocked by browser isolation
 * settings, the other still carries the message. (The real StatementBus has no
 * such fragility; messages go over the Polkadot network.)
 */
export class LocalBus implements DocBus {
    readonly selfAddress: string;
    private cb?: (env: BusEnvelope) => void;
    private bc?: BroadcastChannel;
    private seen = new Set<string>();
    private seq = 0;

    constructor(selfAddress: string) {
        this.selfAddress = selfAddress;
        try {
            this.bc = new BroadcastChannel(CHANNEL);
            this.bc.onmessage = (e) => this.receive(e.data as Wire);
        } catch {
            /* BroadcastChannel unavailable — rely on storage events */
        }
        window.addEventListener("storage", this.onStorage);
    }

    private onStorage = (e: StorageEvent) => {
        if (e.key !== LS_KEY || !e.newValue) return;
        try {
            this.receive(JSON.parse(e.newValue) as Wire);
        } catch {
            /* malformed — ignore */
        }
    };

    private receive(w: Wire) {
        if (!w || !w._id || this.seen.has(w._id)) return;
        this.seen.add(w._id);
        if (this.seen.size > 500) this.seen = new Set([...this.seen].slice(-250));
        this.cb?.(w);
    }

    send(env: BusEnvelope) {
        const w: Wire = { ...env, _id: `${this.selfAddress}:${Date.now()}:${this.seq++}` };
        this.bc?.postMessage(w);
        try {
            localStorage.setItem(LS_KEY, JSON.stringify(w));
        } catch {
            /* storage full / unavailable — ignore */
        }
    }

    subscribe(cb: (env: BusEnvelope) => void) {
        this.cb = cb;
    }

    destroy() {
        this.bc?.close();
        window.removeEventListener("storage", this.onStorage);
    }
}
