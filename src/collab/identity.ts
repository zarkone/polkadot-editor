import { SessionKeyManager } from "@parity/product-sdk-keys";
import type { LocalKvStore } from "@parity/product-sdk-local-storage";

export interface Identity {
    address: string; // SS58
    short: string;
    color: string;
}

// Plain-browser KV store. The SDK's createLocalKvStore is host-only (it routes
// through Polkadot host storage and throws outside a container), so for the
// standalone web app we persist identity in the browser directly.
//
// We use sessionStorage (per-tab), not localStorage (per-origin): each tab is
// its own participant with its own Polkadot account, so two tabs on one machine
// collaborate as two distinct users (and a reload keeps the tab's account).
class BrowserKvStore implements LocalKvStore {
    private prefix: string;
    constructor(prefix: string) {
        this.prefix = prefix;
    }
    private k(key: string) {
        return `${this.prefix}:${key}`;
    }
    async get(key: string) {
        return sessionStorage.getItem(this.k(key));
    }
    async set(key: string, value: string) {
        sessionStorage.setItem(this.k(key), value);
    }
    async remove(key: string) {
        sessionStorage.removeItem(this.k(key));
    }
    async getJSON<T>(key: string): Promise<T | null> {
        const v = sessionStorage.getItem(this.k(key));
        return v ? (JSON.parse(v) as T) : null;
    }
    async setJSON(key: string, value: unknown) {
        sessionStorage.setItem(this.k(key), JSON.stringify(value));
    }
}

export function colorFor(address: string): string {
    let h = 0;
    for (let i = 0; i < address.length; i++) h = (h * 31 + address.charCodeAt(i)) >>> 0;
    // Continuous hue → distinct, vivid colors per account (few collisions).
    return `hsl(${h % 360} 72% 45%)`;
}

export function shorten(address: string): string {
    return address.length > 12 ? `${address.slice(0, 6)}…${address.slice(-4)}` : address;
}

/**
 * Load (or mint, once) this browser's Polkadot account. Persisted via a real
 * BIP39 mnemonic → sr25519 account, so the same person keeps the same SS58
 * address and color across reloads. Used to attribute every edit.
 */
export async function loadIdentity(): Promise<Identity> {
    const store = new BrowserKvStore("cbe-identity");
    const skm = new SessionKeyManager({ store });
    const info = await skm.getOrCreate();
    const address = info.account.ss58Address;
    return { address, short: shorten(address), color: colorFor(address) };
}
