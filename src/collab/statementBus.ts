import { StatementStoreClient } from "@parity/product-sdk-statement-store";
import type { BusEnvelope, DocBus } from "./docBus";

const APP_NAME = "blocks-collab"; // hashed into the topic
const TOPIC = "the-document"; // single shared doc → single topic

/**
 * DocBus backed by the Polkadot Statement Store — presence + snapshot pointers
 * gossip over the network, no server. Cross-machine. Works inside a Polkadot
 * host (host mode signs via the host account). Each envelope is ~150 bytes,
 * well under the 512-byte statement cap.
 */
export class StatementBus implements DocBus {
    readonly selfAddress: string;
    private client: StatementStoreClient;
    private sub?: { unsubscribe: () => void };

    private constructor(client: StatementStoreClient, selfAddress: string) {
        this.client = client;
        this.selfAddress = selfAddress;
    }

    static async create(account: { address: string }): Promise<StatementBus> {
        const client = new StatementStoreClient({ appName: APP_NAME, defaultTtlSeconds: 30 });
        await client.connect({ mode: "host", accountId: [account.address, 42] });
        return new StatementBus(client, account.address);
    }

    async send(env: BusEnvelope) {
        try {
            const ok = await this.client.publish(env, { topic2: TOPIC });
            console.log("[sb] publish", env.t, "ok=", ok);
        } catch (e) {
            console.warn("[sb] publish FAILED", env.t, e);
            throw e;
        }
    }

    subscribe(cb: (env: BusEnvelope) => void) {
        this.sub = this.client.subscribe<BusEnvelope>((s) => {
            console.log("[sb] recv", s.data?.t, "from", String(s.data?.from).slice(0, 8));
            cb(s.data);
        }, { topic2: TOPIC });
    }

    destroy() {
        this.sub?.unsubscribe();
        this.client.destroy();
    }
}
