import { CloudStorageClient, createLazySigner } from "@parity/product-sdk-cloud-storage";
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
        const result = await this.client.store(bytes).send();
        const cid = result.cid?.toString();
        if (!cid) throw new Error("Bulletin upload returned no CID");
        return cid;
    }

    async get(cid: string): Promise<Uint8Array | null> {
        try {
            return await this.client.fetchBytes(cid);
        } catch {
            return null; // not yet propagated / unavailable
        }
    }
}
