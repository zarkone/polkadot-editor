import { toBase64, fromBase64, contentId } from "./bytes";

/**
 * Content-addressed blob storage. put() returns a CID; get() resolves it.
 * Real impl: Bulletin (decentralized, persistent). Local impl below mocks it.
 */
export interface BlobStore {
    put(bytes: Uint8Array): Promise<string>;
    get(cid: string): Promise<Uint8Array | null>;
}

const FETCH_DELAY_MS = 1200; // simulate the Bulletin round-trip so the staged
//                              announce → fetch → land UX is visible locally.

/**
 * Mock Bulletin for local dev: content-addressed, shared across same-origin
 * tabs via localStorage, with an artificial fetch delay. The real BulletinBlobStore
 * (upload extrinsic + preimage fetch) implements the same interface.
 */
export class LocalBlobStore implements BlobStore {
    private prefix = "cbe-blob:";

    async put(bytes: Uint8Array): Promise<string> {
        const cid = await contentId(bytes);
        try {
            localStorage.setItem(this.prefix + cid, toBase64(bytes));
        } catch {
            /* storage full — older blobs will just miss; fine for a demo */
        }
        return cid;
    }

    async get(cid: string): Promise<Uint8Array | null> {
        await new Promise((r) => setTimeout(r, FETCH_DELAY_MS));
        const v = localStorage.getItem(this.prefix + cid);
        return v ? fromBase64(v) : null;
    }
}
