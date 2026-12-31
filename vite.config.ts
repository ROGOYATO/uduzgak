import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react(), {
    name: 'uduzgak-server',
    apply: (_, { command }) => command === 'serve' && !process.env.VITEST,
    async configureServer(server) {
      const { openService } = await import('./accounts/service.mjs')
      const service = openService()
      server.httpServer?.once('close', () => service.close())
      server.middlewares.use((req, res, next) => {
        if (!service.handle(req, res)) {next()}
      })
    },
  }],
})
