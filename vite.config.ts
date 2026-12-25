import { defineConfig } from 'vite'

// A real second HTML entry: native deep links, no client router, and no
// editor/autosave initialization when reading the interactive paper.
export default defineConfig({
  // The diagnostics worker loads only enabled study adapters.
  worker: { format: 'es' },
  build: {
    rollupOptions: { input: { editor: 'index.html', guide: 'guide/index.html' } },
  },
})
