import { isInsideContainerSync } from "@parity/product-sdk-host";
import { LocalBus } from "./localBus";
import { LocalBlobStore } from "./blobStore";
import { StatementBus } from "./statementBus";
import { BulletinBlobStore } from "./bulletinBlobStore";
import { loadIdentity, colorFor, shorten, type Identity } from "./identity";
import { connectHostAccount } from "./polkadot";
import type { DocBus } from "./docBus";
import type { BlobStore } from "./blobStore";

export interface Collab {
    identity: Identity;
    bus: DocBus;
    blobs: BlobStore;
    mode: "polkadot" | "local";
}

/**
 * Wire up the collaboration stack for the current environment:
 *  - inside a Polkadot host → real account + Statement Store + Bulletin
 *  - plain browser → per-tab sr25519 identity + local mocks (BroadcastChannel /
 *    storage events / localStorage blobs) so dev works without a host
 *
 * Either way SnapshotSync sees the same DocBus + BlobStore interfaces.
 */
export async function setupCollab(): Promise<Collab> {
    if (isInsideContainerSync()) {
        const account = await connectHostAccount();
        const identity: Identity = {
            address: account.address,
            short: shorten(account.address),
            color: colorFor(account.address),
        };
        const [blobs, bus] = await Promise.all([
            BulletinBlobStore.create(),
            StatementBus.create(account),
        ]);
        return { identity, bus, blobs, mode: "polkadot" };
    }

    const identity = await loadIdentity();
    return {
        identity,
        bus: new LocalBus(identity.address),
        blobs: new LocalBlobStore(),
        mode: "local",
    };
}
