import { defineConfig, loadEnv } from 'vite'
import { Readable } from 'node:stream'
import puzzles from './api/puzzles'
// Avoid a dev-server reload on the first PDF preview while an editor is open.
export default defineConfig({
  optimizeDeps: { include: ['pdf-lib', '@pdf-lib/fontkit'] },
  plugins: [
    {
      name: 'local-puzzle-api',
      configureServer(server) {
        const env = loadEnv(server.config.mode, server.config.envDir, ['DATABASE_URL', 'NEON_AUTH_'])
        for (const name of ['DATABASE_URL', 'NEON_AUTH_BASE_URL', 'NEON_AUTH_JWKS_URL'])
          if (env[name]) process.env[name] = env[name]
        server.middlewares.use('/api/puzzles', async (req, res) => {
          const request = new Request(new URL(req.url!, 'http://localhost'), {
            method: req.method,
            headers: req.headers as HeadersInit,
            ...(['POST', 'PUT'].includes(req.method!) && {
              body: Readable.toWeb(req) as ReadableStream,
              duplex: 'half',
            }),
          })
          const response = await puzzles.fetch(request)
          res.writeHead(response.status, Object.fromEntries(response.headers))
          res.end(await response.text())
        })
      },
    },
  ],
})
