import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { openTeam } from './team.mjs'

const team = openTeam()
const types = { js: 'text/javascript', css: 'text/css', html: 'text/html' }
const port = Number(process.env.PORT || 4173)
async function serve(req, res) {
  if (req.url.startsWith('/team/')) {return team.handle(req, res)}
  const path = req.url.split('?')[0]
  const asset = path === '/' ? '/index.html' : path
  if (asset === '/index.html' || /^\/assets\/[\w.-]+\.(js|css)$/.test(asset)) {
    try {
      const contents = await readFile(new URL('../dist' + asset, import.meta.url))
      res.setHeader('Content-Type', types[asset.split('.').pop()])
      res.end(contents)
      return
    } catch { /* Missing build or outdated asset. */ }
  }
  res.writeHead(404).end()
}
createServer((req, res) => {void serve(req, res)}).listen(port, '127.0.0.1', () => process.stdout.write('Team workspace on http://127.0.0.1:' + port + '\n'))
