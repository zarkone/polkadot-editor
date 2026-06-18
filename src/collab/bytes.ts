export function toBase64(bytes: Uint8Array): string {
    let bin = "";
    const STEP = 0x8000;
    for (let i = 0; i < bytes.length; i += STEP) {
        bin += String.fromCharCode(...bytes.subarray(i, i + STEP));
    }
    return btoa(bin);
}

export function fromBase64(s: string): Uint8Array {
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
}

/** Content address (hex sha-256) — stands in for a Bulletin CID. */
export async function contentId(bytes: Uint8Array): Promise<string> {
    // Copy into a fresh ArrayBuffer-backed view so the type satisfies BufferSource.
    const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
    return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
}
