import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { colorFor, shorten } from "./identity";

/**
 * Shared control surface between snapshotSync and the editor plugin. The sender
 * tells us exactly where they are, so we never guess from the merge diff:
 *  - `incoming`: author → cursor position. Their snapshot pointer arrived but the
 *    blob is still fetching → render a shimmering ghost at that position.
 *  - `merge`: set right before a fetched snapshot is applied → highlight the
 *    sender's typed range [from,to] in their color, with a named cursor at `to`.
 */
export const hl = {
    merge: null as null | { address: string; from: number; to: number },
    incoming: new Map<string, number>(), // author → cursor position
};

const HOLD_MS = 1400;
const key = new PluginKey<{ hls: Hl[] }>("merge-highlight");

type Hl = { from: number; to: number; address: string; born: number };

function cursorWidget(color: string, name: string): HTMLElement {
    const wrap = document.createElement("span");
    wrap.className = "merge-cursor";
    wrap.style.setProperty("--c", color);
    const caret = document.createElement("span");
    caret.className = "merge-caret";
    const label = document.createElement("span");
    label.className = "merge-label";
    label.textContent = name;
    wrap.append(caret, label);
    return wrap;
}

function ghostWidget(color: string, name: string): HTMLElement {
    const wrap = document.createElement("span");
    wrap.className = "merge-ghost";
    wrap.style.setProperty("--c", color);
    const bar = document.createElement("span");
    bar.className = "merge-ghost-bar";
    const label = document.createElement("span");
    label.className = "merge-ghost-label";
    label.textContent = `${name} ⟳`;
    wrap.append(bar, label);
    return wrap;
}

function clamp(pos: number, max: number): number {
    return Math.max(0, Math.min(pos, max));
}

export function createMergeHighlightPlugin() {
    return new Plugin<{ hls: Hl[] }>({
        key,
        state: {
            init: () => ({ hls: [] }),
            apply(tr, value) {
                const now = Date.now();
                const hls = value.hls
                    .map((h) => ({
                        ...h,
                        from: tr.mapping.map(h.from, -1),
                        to: tr.mapping.map(h.to, 1),
                    }))
                    .filter((h) => now - h.born < HOLD_MS);

                // A snapshot just merged — use the sender's reported range.
                if (tr.docChanged && hl.merge) {
                    const m = hl.merge;
                    hl.merge = null;
                    const max = tr.doc.content.size;
                    const from = clamp(m.from, max);
                    const to = clamp(m.to, max);
                    hls.push({ from, to, address: m.address, born: now });
                }
                return { hls };
            },
        },
        props: {
            decorations(state) {
                const st = key.getState(state);
                if (!st) return DecorationSet.empty;
                const now = Date.now();
                const max = state.doc.content.size;
                const decos: Decoration[] = [];

                // Landed highlights: fading inline range + named cursor at `to`.
                for (const h of st.hls) {
                    const color = colorFor(h.address);
                    const o = Math.max(0, 1 - (now - h.born) / HOLD_MS);
                    if (h.to > h.from) {
                        decos.push(
                            Decoration.inline(h.from, h.to, {
                                class: "merge-hl",
                                style: `--c:${color};--o:${o}`,
                            }),
                        );
                    }
                    decos.push(
                        Decoration.widget(clamp(h.to, max), () => cursorWidget(color, shorten(h.address)), {
                            side: 1,
                            key: `merge-cur-${h.born}`,
                        }),
                    );
                }

                // Incoming ghosts at the sender's reported cursor position.
                for (const [address, pos] of hl.incoming) {
                    const color = colorFor(address);
                    decos.push(
                        Decoration.widget(clamp(pos, max), () => ghostWidget(color, shorten(address)), {
                            side: 1,
                            key: `merge-ghost-${address}`,
                        }),
                    );
                }
                return DecorationSet.create(state.doc, decos);
            },
        },
        view(view) {
            const iv = window.setInterval(() => {
                const st = key.getState(view.state);
                if ((st && st.hls.length) || hl.incoming.size) {
                    view.dispatch(view.state.tr.setMeta(key, { tick: true }));
                }
            }, 120);
            return { destroy: () => window.clearInterval(iv) };
        },
    });
}
