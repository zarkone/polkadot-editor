import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import { useEffect, useMemo, useState } from "react";
import * as Y from "yjs";
import { useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/mantine";
import { SnapshotSync } from "./collab/snapshotSync";
import { LocalBus } from "./collab/localBus";
import { LocalBlobStore } from "./collab/blobStore";
import { loadIdentity, colorFor, shorten, type Identity } from "./collab/identity";
import { createMergeHighlightPlugin } from "./collab/mergeHighlight";
import "./App.css";

export default function App() {
    const [identity, setIdentity] = useState<Identity | null>(null);
    useEffect(() => {
        loadIdentity().then(setIdentity);
    }, []);

    if (!identity) {
        return <div className="loading">Minting your Polkadot identity…</div>;
    }
    return <DocEditor identity={identity} />;
}

function DocEditor({ identity }: { identity: Identity }) {
    const { doc, sync } = useMemo(() => {
        const doc = new Y.Doc();
        // LocalBus (tabs) + LocalBlobStore (mock Bulletin) today; StatementBus +
        // BulletinBlobStore drop in unchanged for cross-machine over Polkadot.
        const bus = new LocalBus(identity.address);
        const blobs = new LocalBlobStore();
        const sync = new SnapshotSync(doc, bus, blobs);
        return { doc, sync };
    }, [identity]);

    useEffect(() => () => sync.destroy(), [sync]);

    const [contributors, setContributors] = useState<string[]>([identity.address]);
    const [syncing, setSyncing] = useState<Set<string>>(new Set());
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        sync.onContributors = setContributors;
        sync.onIncoming = (from) =>
            setSyncing((s) => new Set(s).add(from));
        sync.onSettled = (from) =>
            setSyncing((s) => {
                const next = new Set(s);
                next.delete(from);
                return next;
            });
    }, [sync]);

    const editor = useCreateBlockNote({
        collaboration: {
            fragment: doc.getXmlFragment("document-store"),
            user: { name: identity.short, color: identity.color },
        },
    });

    useEffect(() => {
        editor._tiptapEditor.registerPlugin(createMergeHighlightPlugin());
        // Let the sync engine read our cursor so snapshots carry their position.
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
                <span className="app-sub">one shared doc · synced over Polkadot</span>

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

                <button className="share-btn" onClick={share}>
                    {copied ? "Copied ✓" : "Share"}
                </button>
            </header>

            <main className="editor-shell">
                <BlockNoteView editor={editor} theme="light" />
            </main>
        </div>
    );
}
