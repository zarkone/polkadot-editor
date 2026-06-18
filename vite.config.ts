import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // BlockNote bundles its own Yjs; importing yjs/y-protocols ourselves can pull
  // a second copy, which breaks Yjs's instanceof checks. Force a single copy.
  resolve: {
    dedupe: ['yjs', 'y-protocols', 'y-prosemirror', 'prosemirror-state', 'prosemirror-view', 'prosemirror-model'],
  },
  optimizeDeps: {
    include: ['yjs', 'y-protocols/awareness'],
  },
})
