import { CloudStorageClient, createLazySigner, calculateCid } from "@parity/product-sdk-cloud-storage";
import { getPreimageManager } from "@parity/product-sdk-host";
import type { BlobStore } from "./blobStore";
import { signerManager } from "./polkadot";

/**
 * BlobStore backed by Bulletin (Cloud Storage). Real decentralized,
 * content-addressed storage — the document snapshots live here, persistently.
 *
 * Uploads need a Bulletin allowance and reads are container-only, so this only
 * works inside a Polkadot host (same as the RPS tutorial's Level 2).
 */
export class BulletinBlobStore implements BlobStore {
    private client: CloudStorageClient;
    private constructor(client: CloudStorageClient) {
        this.client = client;
    }

    static async create(): Promise<BulletinBlobStore> {
        const client = await CloudStorageClient.create({
            environment: "summit",
            signer: createLazySigner(() => signerManager.getSigner()),
        });
        return new BulletinBlobStore(client);
    }

    async put(bytes: Uint8Array): Promise<string> {
        // Prefer the host-sponsored path: the host's account pays for storage,
        // so we don't need our own Bulletin allowance (a fresh product account
        // has none → a signed store() fails with Invalid::Payment). The CID is
        // content-addressed, so fetchBytes() resolves it the same way.
        const preimages = await getPreimageManager();
        if (preimages) {
            await preimages.submit(bytes);
            return (await calculateCid(bytes)).toString();
        }
        // Fallback: signed store (requires the account to have an allowance).
        const result = await this.client.store(bytes).send();
        const cid = result.cid?.toString();
        if (!cid) throw new Error("Bulletin upload returned no CID");
        return cid;
    }

    async get(cid: string): Promise<Uint8Array | null> {
        try {
            const bytes = await this.client.fetchBytes(cid);
            console.log("[bb] fetchBytes ok", bytes.length, "B for", cid.slice(0, 14));
            return bytes;
        } catch (e) {
            console.warn("[bb] fetchBytes FAILED for", cid.slice(0, 14), e);
            return null; // not yet propagated / unavailable
        }
    }
}
