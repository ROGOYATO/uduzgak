import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react(), {
    name: 'uduzgak-server',
    apply: (_, { command }) => command === 'serve' && !process.env.VITEST,
    async configureServer(server) {
      const { openApp } = await import('./server/app.mjs')
      const app = openApp()
      server.httpServer?.once('close', () => app.close())
      server.middlewares.use((req, res, next) => {
        if (req.url?.startsWith('/api/')) {void app.handle(req, res)}
        else {next()}
      })
    },
  }],
})
