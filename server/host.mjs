import { createPublicKey, randomInt } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { portableName } from '../shared/file-kinds.mjs'
import { serverVersion } from '../shared/version.mjs'
import { openFiles } from './files.mjs'
import { readJson, reject, respond, sendJson } from './http.mjs'
import { readPass } from './passes.mjs'
import { createLimiter } from './passwords.mjs'

/**
 * One server: the root folder of its owner, and the folders they offer to others.
 * It knows people only by passes that the account service signed.
 *
 * "settings" is a file with the ID, owner and key it got when someone claimed it.
 * "app" is the address of the web app, the only page that may read answers.
 */
export function openHost({ directory, settings, app, key }) {
  let claimed = existsSync(settings) ? JSON.parse(readFileSync(settings).toString()) : undefined
  let publicKey = createPublicKey(claimed?.key ?? key)
  const code = Array.from({ length: 8 }, () => randomInt(10)).join('')
  const limit = createLimiter(20)
  let files = claimed && openFiles(directory, claimed)

  function claim({ server, user, name }) {
    claimed = { id: server, owner: user, key }
    publicKey = createPublicKey(key)
    mkdirSync(dirname(settings), { recursive: true })
    writeFileSync(settings + '.new', JSON.stringify(claimed, null, 2) + '\n', { mode: 0o600 })
    renameSync(settings + '.new', settings)
    files = openFiles(directory, claimed)
    files.served.create(portableName(name))
  }

  function allowApp(req, res) {
    if (!app || req.headers.origin !== app) {return}
    res.setHeader('Access-Control-Allow-Origin', app)
    res.setHeader('Vary', 'Origin')
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Filename')
    res.setHeader('Access-Control-Max-Age', '600')
  }

  return {
    code, claim,
    get claimed() {return claimed},
    get files() {return files},
    close() {files?.close()},
    handle(req, res, url) {
      allowApp(req, res)
      if (req.method === 'OPTIONS') {
        res.writeHead(204).end()
        return
      }
      return respond(res, async () => {
        const { pathname, searchParams: query } = new URL(url, 'http://localhost')
        if (!pathname.startsWith('/api/')) {reject(404, 'This is an uduzgak server. Open the app to use it.')}
        if (!['GET', 'POST'].includes(req.method)) {reject(405, 'Unknown request.')}
        const name = pathname.slice('/api/'.length)
        if (name === 'hello') {return sendJson(res, { uduzgak: serverVersion })}
        const pass = readPass(publicKey, req.headers.authorization?.replace(/^Bearer /, ''))
        if (!pass) {reject(401, 'You are signed out.')}
        if (name === 'claim' && req.method === 'POST') {
          limit('claim')
          const input = await readJson(req, 4096)
          if (claimed) {reject(409, 'This server already belongs to ' + claimed.owner + '.')}
          if (input.code !== code) {reject(403, 'This link is from an earlier start of the server. Use the newest one it printed.')}
          claim({ ...pass, name: typeof input.name === 'string' && input.name.trim() ? input.name : 'My files' })
          return sendJson(res, {})
        }
        if (!claimed) {reject(409, 'This server is not set up yet. Open the link it printed.')}
        if (pass.server !== claimed.id) {reject(401, 'This pass is for another server.')}
        return files.handle(req, res, { name, query, user: pass.user })
      })
    },
  }
}
