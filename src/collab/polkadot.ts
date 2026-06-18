import { SignerManager, HostProvider } from "@parity/product-sdk-signer";

// The app's product identity. Update to your deployed .dot domain (the host
// scopes the product account + signing to this, like the RPS tutorial's
// PRODUCT_ID). 9+ chars, ends in two digits.
export const PRODUCT_ID = "blocksapp01.dot";

export const signerManager = new SignerManager({
    dappName: "blocks-collab",
    createProvider: () =>
        new HostProvider({
            productAccount: { dotNsIdentifier: PRODUCT_ID, derivationIndex: 0 },
        }),
});

/** Connect to the host and select the product account (inside a Polkadot host). */
export async function connectHostAccount() {
    const res = await signerManager.connect("host");
    if (res.ok && res.value.length > 0) {
        signerManager.selectAccount(res.value[0].address);
    }
    const account = signerManager.getState().selectedAccount;
    if (!account) throw new Error("No host account available");
    return account;
}
