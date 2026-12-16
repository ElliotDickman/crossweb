import { defineConfig } from 'vite'
// Avoid a dev-server reload on the first PDF preview while an editor is open.
export default defineConfig({ optimizeDeps: { include: ['pdf-lib', '@pdf-lib/fontkit'] } })
