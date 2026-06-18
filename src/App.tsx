import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import { useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/mantine";
import "./App.css";

export default function App() {
    // Phase 1: a local, single-user block editor. Phase 2 swaps this for a
    // Yjs-backed doc synced peer-to-peer (WebRTC signaled via Statement Store).
    const editor = useCreateBlockNote({
        initialContent: [
            { type: "heading", content: "Collaborative Block Editor" },
            {
                type: "paragraph",
                content:
                    "A Notion-style block editor. Try the slash menu (type “/”), drag blocks by their handle, and edit freely. Real-time peer-to-peer collaboration comes next.",
            },
            { type: "paragraph", content: "" },
        ],
    });

    return (
        <div className="app">
            <header className="app-header">
                <span className="app-title">▣ blocks</span>
                <span className="app-status app-status--local">solo · local</span>
            </header>

            <main className="editor-shell">
                <BlockNoteView editor={editor} theme="light" />
            </main>
        </div>
    );
}
