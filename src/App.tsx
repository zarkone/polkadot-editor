import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import { useEffect, useMemo, useState } from "react";
import * as Y from "yjs";
import { useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/mantine";
import { SnapshotSync } from "./collab/snapshotSync";
import { setupCollab, type Collab } from "./collab/setup";
import { colorFor, shorten } from "./collab/identity";
import { createMergeHighlightPlugin } from "./collab/mergeHighlight";
import "./App.css";

export default function App() {
    const [collab, setCollab] = useState<Collab | null>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        setupCollab().then(setCollab, (e) => setError(String(e?.message ?? e)));
    }, []);

    if (error) {
        return <div className="loading">Couldn’t connect: {error}</div>;
    }
    if (!collab) {
        return <div className="loading">Connecting…</div>;
    }
    return <DocEditor collab={collab} />;
}

function DocEditor({ collab }: { collab: Collab }) {
    const { identity, bus, blobs, mode } = collab;

    const { doc, sync } = useMemo(() => {
        const doc = new Y.Doc();
        const sync = new SnapshotSync(doc, bus, blobs);
        return { doc, sync };
    }, [bus, blobs]);

    useEffect(() => () => sync.destroy(), [sync]);

    const [contributors, setContributors] = useState<string[]>([identity.address]);
    const [syncing, setSyncing] = useState<Set<string>>(new Set());
    const [copied, setCopied] = useState(false);
    const [dirty, setDirty] = useState(false);
    const [autosave, setAutosave] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saveErr, setSaveErr] = useState(false);

    useEffect(() => {
        sync.onContributors = setContributors;
        sync.onDirty = setDirty;
        sync.onIncoming = (from) => setSyncing((s) => new Set(s).add(from));
        sync.onSettled = (from) =>
            setSyncing((s) => {
                const next = new Set(s);
                next.delete(from);
                return next;
            });
    }, [sync]);

    const save = async () => {
        setSaving(true);
        try {
            await sync.save();
            setSaveErr(false);
        } catch {
            setSaveErr(true);
        } finally {
            setSaving(false);
        }
    };
    const toggleAutosave = (on: boolean) => {
        setAutosave(on);
        sync.setAutosave(on);
    };

    const editor = useCreateBlockNote({
        collaboration: {
            fragment: doc.getXmlFragment("document-store"),
            user: { name: identity.short, color: identity.color },
        },
    });

    useEffect(() => {
        editor._tiptapEditor.registerPlugin(createMergeHighlightPlugin());
        sync.getCursor = () => {
            try {
                return editor.prosemirrorView.state.selection.head;
            } catch {
                return 0;
            }
        };
    }, [editor, sync]);

    const share = async () => {
        await navigator.clipboard.writeText(window.location.href);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
    };

    return (
        <div className="app">
            <header className="app-header">
                <span className="app-title">▣ blocks</span>
                <span className="app-sub">
                    one shared doc · {mode === "polkadot" ? "synced over Polkadot" : "local preview"}
                </span>

                <div className="contributors">
                    {contributors.map((addr) => {
                        const color = colorFor(addr);
                        const isSyncing = syncing.has(addr);
                        return (
                            <span
                                key={addr}
                                className={`contributor ${isSyncing ? "is-syncing" : ""}`}
                                title={addr}
                                style={{ borderColor: color, color }}
                            >
                                <span className="dot" style={{ background: color }} />
                                {addr === identity.address ? "you" : shorten(addr)}
                                {isSyncing && <span className="sync-spin">⟳</span>}
                            </span>
                        );
                    })}
                </div>

                <div className="toolbar">
                    <label className="autosave">
                        <input
                            type="checkbox"
                            checked={autosave}
                            onChange={(e) => toggleAutosave(e.target.checked)}
                        />
                        Autosave 5s
                    </label>
                    <button
                        className={`save-btn ${dirty || saveErr ? "is-dirty" : ""} ${saveErr ? "is-err" : ""}`}
                        onClick={save}
                        disabled={saving || (!dirty && !saveErr)}
                    >
                        {saving
                            ? "Saving…"
                            : saveErr
                              ? "Save failed — retry"
                              : dirty
                                ? "Save"
                                : "Saved ✓"}
                    </button>
                    <button className="share-btn" onClick={share}>
                        {copied ? "Copied ✓" : "Share"}
                    </button>
                </div>
            </header>

            <section className="how">
                <div className="how-card" style={{ "--accent": "#7c3aed" } as React.CSSProperties}>
                    <span className="how-icon">📄</span>
                    <div>
                        <div className="how-title">One shared doc</div>
                        <div className="how-desc">Everyone with the link edits the same page.</div>
                    </div>
                </div>
                <div className="how-card" style={{ "--accent": "#0891b2" } as React.CSSProperties}>
                    <span className="how-icon">🛰️</span>
                    <div>
                        <div className="how-title">No server</div>
                        <div className="how-desc">Snapshots on Bulletin, pointers gossiped over Polkadot’s Statement Store.</div>
                    </div>
                </div>
                <div className="how-card" style={{ "--accent": "#db2777" } as React.CSSProperties}>
                    <span className="how-icon">🎨</span>
                    <div>
                        <div className="how-title">Watch it land</div>
                        <div className="how-desc">Each peer’s chunk highlights in their colour, tagged with their account.</div>
                    </div>
                </div>
            </section>

            <main className="editor-shell">
                <BlockNoteView editor={editor} theme="light" />
            </main>
        </div>
    );
}
