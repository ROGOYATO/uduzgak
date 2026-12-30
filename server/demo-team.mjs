import { randomBytes } from 'node:crypto'

export function localRequest(req) {
  const host = req.headers.host ?? ''
  const address = req.socket.remoteAddress
  return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address) &&
    /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) &&
    !req.headers.forwarded && !req.headers['x-forwarded-for'] && !req.headers['x-forwarded-host']
}

export function withDemoTeam(primary, createTeam) {
  const key = randomBytes(24).toString('base64url')
  let demo
  return {
    close() {
      demo?.close()
      primary.close()
    },
    handle(req, res) {
      if (req.url === '/team/demo') {
        const origin = req.headers.origin
        const host = req.headers.host
        if (req.method !== 'POST' || !localRequest(req) ||
          (origin !== 'http://' + host && origin !== 'https://' + host)) {
          res.writeHead(403).end()
          return
        }
        demo ??= createTeam(':memory:', key, 'Demo team')
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
        res.end(JSON.stringify({ token: key }))
        return
      }
      if (demo?.accepts(req) && localRequest(req)) {return demo.handle(req, res)}
      primary.handle(req, res)
    },
  }
}
