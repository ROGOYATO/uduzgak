import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react(), {
    name: 'team',
    async configureServer(server) {
      const { openTeam } = await import('./server/team.mjs')
      const team = openTeam()
      server.httpServer?.once('close', () => team.close())
      server.middlewares.use((req, res, next) => {
        if (req.url?.startsWith('/team/')) {team.handle(req, res)}
        else {next()}
      })
    },
  }],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ }],
        },
      },
    },
  },
})
