import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// Note: intentionally NOT wrapped in <StrictMode>. StrictMode double-mounts
// components in dev (setup → cleanup → setup), which tears down stateful sync
// providers (Yjs / BroadcastChannel / WebRTC) on the first cleanup and leaves
// them dead. Standard practice for collaborative editors backed by a live
// provider.
createRoot(document.getElementById('root')!).render(<App />)
