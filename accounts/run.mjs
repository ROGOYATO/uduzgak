import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { openService } from './service.mjs'

const service = openService()
const built = pathToFileURL(resolve(process.argv[2] ?? 'dist') + '/')
const { HOST = '127.0.0.1' } = process.env
const port = Number(process.env.PORT || 4173)
const types = { js: 'text/javascript', css: 'text/css', html: 'text/html', svg: 'image/svg+xml' }

async function serve(req, res) {
  const answer = service.handle(req, res)
  if (answer) {return answer}
  const path = req.url.split('?')[0]
  const asset = path === '/' ? '/index.html' : path
  if (asset === '/index.html' || /^\/(assets\/[\w.-]+\.(js|css)|icon\.svg)$/.test(asset)) {
    try {
      const contents = await readFile(new URL('.' + asset, built))
      res.setHeader('Content-Type', types[asset.split('.').pop()])
      res.end(contents)
      return
    } catch { /* The build is missing, or the page is from an earlier one. */ }
  }
  res.writeHead(404).end()
}

// Unless HOST says otherwise, only this computer can connect directly. Put an HTTPS proxy in front to let others in.
const server = createServer((req, res) => {void serve(req, res)})
  .listen(port, HOST, () => process.stdout.write('uduzgak runs on http://localhost:' + port + '\n'))
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    service.close()
    server.close()
    server.closeAllConnections()
  })
}
