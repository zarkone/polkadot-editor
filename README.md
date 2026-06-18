# ▣ Blocks — a serverless collaborative editor

A Notion-style block editor where everyone edits **one shared document** — with
**no server anywhere**. It runs entirely on Polkadot:

- Each **save** snapshots the document to **Bulletin** (decentralised,
  content-addressed storage).
- A tiny **pointer** to that snapshot is gossiped over the **Statement Store**.
- Peers fetch it and merge conflict-free (Yjs), and you **watch each
  contribution land** — highlighted in the author's colour and tagged with
  their Polkadot account.

No backend, no database, no signalling server. Share the link, open it
together, and edit.
