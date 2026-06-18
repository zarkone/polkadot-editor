/**
 * The message bus for the single shared document. Carries tiny, attributed
 * envelopes between participants — now just presence + snapshot *pointers*
 * (the document blobs live in the BlobStore / Bulletin, not here).
 *
 *   - LocalBus     → same-machine tabs (BroadcastChannel + storage events)
 *   - StatementBus → Polkadot Statement Store, cross-machine (no server)
 *
 * Envelopes are well under the 512-byte Statement Store cap (a CID is ~64 hex
 * chars). Every envelope is tagged with the sender's SS58 address → attribution.
 */
export interface BusEnvelope {
    from: string; // sender SS58 address (for attribution / colour)
    inst?: string; // per-instance id — distinguishes two windows of one account,
    //                and lets us drop our OWN statements (the Statement Store
    //                echoes them back) without dropping a peer on the same account
    t: "hello" | "snapshot";
    cid?: string; // for "snapshot": the blob's content id
    pos?: number; // sender's cursor head at snapshot time (for ghost + cursor)
    anchor?: number; // sender's cursor at previous snapshot ([anchor,pos] = typed range)
    b?: 1; // bulk catch-up (initial full state) — apply without highlighting
}

export interface DocBus {
    readonly selfAddress: string;
    send(env: BusEnvelope): void | Promise<void>;
    subscribe(cb: (env: BusEnvelope) => void): void;
    destroy(): void;
}
