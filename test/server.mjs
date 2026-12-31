import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openService } from '../accounts/service.mjs'

export const password = 'local test password'

function request(address, { body, headers = {} } = {}) {
  const raw = typeof body === 'string' || ArrayBuffer.isView(body)
  return fetch(address, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': raw ? 'application/octet-stream' : 'application/json', ...headers },
    body: body === undefined || raw ? body : JSON.stringify(body),
  })
}

/** A real account service on a temporary directory, with servers inside it, driven over HTTP like the browser does. */
export async function startService(options = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'uduzgak-'))
  let service = openService({ directory, demo: false, embed: true, ...options })
  const server = createServer((req, res) => {if (!service.handle(req, res)) {res.writeHead(404).end()}})
  await new Promise(resolve => {server.listen(0, '127.0.0.1', resolve)})
  const url = 'http://127.0.0.1:' + server.address().port
  const homes = new Map()

  /** A request to the account service. */
  function send(path, { cookie = '', headers = {}, body } = {}) {
    return request(url + '/api/' + path, { body, headers: { Cookie: cookie, 'X-Uduzgak': '1', Origin: url, ...headers } })
  }

  async function enter(action, credentials) {
    const response = await send('account/' + action, { body: credentials })
    if (!response.ok) {throw new Error('Sign-in failed: ' + response.status)}
    const cookie = response.headers.get('set-cookie').split(';')[0]
    const { username } = await response.json()
    const account = (path, body) => send(path, { cookie, body, headers: { 'X-Account': username } })
    const passFor = async id => (await (await account('pass?server=' + id)).json()).pass
    const [own] = (await (await account('places')).json()).servers
    if (own) {homes.set(username, own.id)}

    /** A request to the server that the path is on, or to your own. */
    async function call(operation, path = username, body = undefined, headers = {}) {
      const id = homes.get(path.split('/')[0]) ?? homes.get(username)
      return request(url + '/servers/' + id + '/api/' + operation + (operation.includes('?') ? '&' : '?') + 'path=' + encodeURIComponent(path),
        { body, headers: { Authorization: 'Bearer ' + await passFor(id), ...headers } })
    }
    const json = async (...args) => (await call(...args)).json()
    return {
      username, cookie, account, call, json, passFor,
      status: async (...args) => (await call(...args)).status,
      upload: (path, name, bytes, operation = 'file') => call(operation, path, bytes, { 'X-Filename': encodeURIComponent(name) }),
      /** What this person sees when they connect to a folder of someone. */
      connect: async (owner, folder) => (await json('connect?folders=' + folder, owner)).folders[0],
      /** Offers a folder through your own server, and returns its ID. */
      async offer(folder) {
        const { needsId } = await json('share', username + '/' + folder, {})
        if (needsId) {
          const { id } = await (await account('folder-add', { server: homes.get(username) })).json()
          await call('share', username + '/' + folder, { id })
        }
        return (await json('server')).folders.find(entry => entry.name === folder).id
      },
    }
  }

  return {
    url, directory, send, enter, request, homes,
    files: (username, ...path) => join(directory, 'servers', homes.get(username), 'files', ...path),
    async signUp(username, { server: hosts = true } = {}) {
      const person = await enter('register', { username, password })
      return hosts ? this.addServer(person) : person
    },
    async addServer(person, name) {
      const { id } = await (await person.account('server-add', { local: true, name })).json()
      if (!homes.has(person.username)) {homes.set(person.username, id)}
      return person
    },
    restart() {
      service.close()
      service = openService({ directory, demo: false, embed: true, ...options })
    },
    async stop() {
      await new Promise(resolve => {
        server.close(resolve)
        server.closeAllConnections()
      })
      service.close()
      rmSync(directory, { recursive: true, force: true })
    },
  }
}
