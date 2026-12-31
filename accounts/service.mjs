import { createPrivateKey, createPublicKey, generateKeyPairSync } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { openHost } from '../server/host.mjs'
import { localRequest, readJson, reject, respond, sendJson } from '../server/http.mjs'
import { signPass } from '../server/passes.mjs'
import { createLimiter } from '../server/passwords.mjs'
import { openAccounts } from './accounts.mjs'
import { demoUsers } from '../shared/demo-users.mjs'
import { addDemoFiles, demoVersion } from './demo.mjs'
import { openDirectory } from './directory.mjs'

function loadKey(path) {
  if (!existsSync(path)) {
    writeFileSync(path, generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 })
  }
  return createPrivateKey(readFileSync(path))
}

/**
 * The account service: who people are, and which server has which folder.
 *
 * On your own computer it can also run servers inside itself, below /servers/<id>, so trying uduzgak
 * takes one command. Those are ordinary servers that know people only by their passes.
 */
export function openService({
  directory = process.env.UDUZGAK_DIR || join(homedir(), '.uduzgak'),
  demo = process.env.UDUZGAK_DEMO !== '0',
  /** Lets people on this computer keep files here, without starting a server first. */
  embed = demo,
} = {}) {
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(join(directory, 'accounts.sqlite'))
  const accounts = openAccounts(db, { demo, embed })
  const places = openDirectory(db)
  const privateKey = loadKey(join(directory, 'pass-key.pem'))
  const key = createPublicKey(privateKey).export({ type: 'spki', format: 'pem' })
  const limitChecks = createLimiter(10)

  function openEmbedded(id) {
    const place = join(directory, 'servers', id)
    return openHost({ directory: join(place, 'files'), settings: join(place, 'settings', 'server.json'), key })
  }
  // An older demo makes room for the new one.
  const startsDemo = demo && db.prepare('PRAGMA user_version').get().user_version < demoVersion && accounts.addDemoUsers()
  if (startsDemo) {
    for (const { username } of demoUsers) {places.removeServersOf(username)}
  }
  const embedded = new Map(places.embedded().map(id => [id, openEmbedded(id)]))

  function addEmbedded(user, name) {
    const id = places.addServer('', user)
    places.setAddress(id, '/servers/' + id, user)
    const host = openEmbedded(id)
    host.claim({ server: id, user, name })
    embedded.set(id, host)
    return { id, host }
  }

  if (startsDemo) {
    accounts.setDemoFolders(addDemoFiles((username, name) => {
      const { id, host } = addEmbedded(username, name)
      return { ...host.files, addFolderId: () => places.addFolder(id, username) }
    }))
    db.exec('PRAGMA user_version=' + demoVersion)
  }

  const views = {
    places: ({ query, user }) => places.places((query.get('folders') ?? '').split(',').slice(0, 200), user),
    pass({ query, user }) {
      const server = query.get('server')
      if (!places.hasServer(server)) {reject(404, 'This server is no longer connected to an account.')}
      return { pass: signPass(privateKey, { user, server }) }
    },
    user({ query }) {
      const name = query.get('name')
      return { username: accounts.findUser(name) ?? reject(404, 'No account is called “' + name + '”. Ask them for their exact username.') }
    },
    async reachable({ query, user }) {
      limitChecks(user)
      return { reachable: await places.reachable(query.get('server'), user) }
    },
  }
  const actions = {
    'server-add'({ req, user, input }) {
      if (!input.local) {return { id: places.addServer(places.readAddress(input.address), user) }}
      if (!embed || !localRequest(req)) {reject(403, 'Files can only be kept here on the computer that runs uduzgak.')}
      return { id: addEmbedded(user, typeof input.name === 'string' ? input.name : 'My files').id }
    },
    'server-address'({ user, input }) {
      if (embedded.has(input.id)) {reject(409, 'This server runs together with the app, so its address is fixed.')}
      places.setAddress(input.id, places.readAddress(input.address), user)
      return {}
    },
    'server-remove'({ user, input }) {
      places.removeServer(input.id, user)
      embedded.get(input.id)?.close()
      embedded.delete(input.id)
      return {}
    },
    'folder-add': ({ user, input }) => ({ id: places.addFolder(input.server, user) }),
    'folder-move'({ user, input }) {
      places.moveFolder(input.id, input.server, user)
      return {}
    },
  }

  return {
    close() {
      for (const host of embedded.values()) {host.close()}
      db.close()
    },
    /** Answers everything below /api/ and /servers/. Returns false for other addresses. */
    handle(req, res) {
      const [, id, rest] = /^\/servers\/([\w-]+)(\/.*)$/.exec(req.url) ?? []
      if (id && embedded.has(id)) {return embedded.get(id).handle(req, res, rest)}
      if (!id && !req.url.startsWith('/api/')) {return false}
      return respond(res, async () => {
        const { pathname, searchParams: query } = new URL(req.url, 'http://localhost')
        const [name, action, ...more] = pathname.slice('/api/'.length).split('/')
        if (id || more.length || (action && name !== 'account')) {reject(404, 'Unknown request.')}
        if (!['GET', 'POST'].includes(req.method)) {reject(405, 'Unknown request.')}
        if (name === 'account') {return accounts.handle(req, res, action)}
        // Servers fetch this once, to recognize the passes signed here.
        if (name === 'key') {return sendJson(res, { key })}
        const user = accounts.identify(req)
        const operations = req.method === 'POST' ? actions : views
        if (!Object.hasOwn(operations, name)) {reject(404, 'Unknown request.')}
        const input = req.method === 'POST' ? await readJson(req, 4096) : undefined
        return sendJson(res, await operations[name]({ req, query, user, input }))
      })
    },
  }
}
