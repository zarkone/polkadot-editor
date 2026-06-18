import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import { useEffect, useMemo, useState } from "react";
import * as Y from "yjs";
import { useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/mantine";
import { BroadcastProvider } from "./collab/broadcastProvider";
import "./App.css";

const COLORS = ["#e11d48", "#7c3aed", "#0891b2", "#ea580c", "#16a34a", "#db2777"];

function getRoom(): string {
    const fromUrl = new URLSearchParams(window.location.search).get("doc");
    return fromUrl?.trim() || "welcome";
}

function randomUser() {
    const n = Math.floor(Math.random() * 1000);
    return { name: `Guest ${n}`, color: COLORS[n % COLORS.length] };
}

export default function App() {
    const room = useMemo(getRoom, []);

    // One Yjs doc + provider per room, created once.
    const { doc, provider, user } = useMemo(() => {
        const doc = new Y.Doc();
        const provider = new BroadcastProvider(room, doc);
        return { doc, provider, user: randomUser() };
    }, [room]);

    useEffect(() => () => provider.destroy(), [provider]);

    // Live participant count from awareness.
    const [peers, setPeers] = useState(1);
    useEffect(() => {
        const sync = () => setPeers(Math.max(1, provider.awareness.getStates().size));
        provider.awareness.on("change", sync);
        sync();
        return () => provider.awareness.off("change", sync);
    }, [provider]);

    const editor = useCreateBlockNote({
        collaboration: {
            provider,
            fragment: doc.getXmlFragment("document-store"),
            user,
            showCursorLabels: "activity",
        },
    });

    return (
        <div className="app">
            <header className="app-header">
                <span className="app-title">▣ blocks</span>
                <span className="app-room">doc: {room}</span>
                <span
                    className="app-status app-status--live"
                    style={{ background: `${user.color}1a`, color: user.color }}
                >
                    ● {peers} {peers === 1 ? "person" : "people"} here
                </span>
            </header>

            <main className="editor-shell">
                <BlockNoteView editor={editor} theme="light" />
            </main>
        </div>
    );
}
