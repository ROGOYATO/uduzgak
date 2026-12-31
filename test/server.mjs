import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openApp } from '../server/app.mjs'

export const password = 'local test password'

/** A real server on a temporary directory, driven over HTTP like the browser does. */
export async function startServer(options = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'uduzgak-'))
  let app = openApp({ directory, demo: false, ...options })
  const server = createServer((req, res) => {void app.handle(req, res)})
  await new Promise(resolve => {server.listen(0, '127.0.0.1', resolve)})
  const url = 'http://127.0.0.1:' + server.address().port

  function send(path, { cookie = '', body, headers = {} } = {}) {
    const raw = typeof body === 'string' || ArrayBuffer.isView(body)
    return fetch(url + '/api/' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Cookie: cookie, 'X-Uduzgak': '1', Origin: url, 'Content-Type': raw ? 'application/octet-stream' : 'application/json', ...headers },
      body: body === undefined || raw ? body : JSON.stringify(body),
    })
  }

  async function enter(action, body) {
    const response = await send('account/' + action, { body })
    if (!response.ok) {throw new Error('Sign-in failed: ' + response.status)}
    const cookie = response.headers.get('set-cookie').split(';')[0]
    const { username } = await response.json()
    const call = (operation, path, data, headers) => send(operation + (operation.includes('?') ? '&' : '?') + 'path=' + encodeURIComponent(path ?? ''),
      { cookie, body: data, headers: { 'X-Account': username, ...headers } })
    return {
      username, cookie, call,
      json: async (...args) => (await call(...args)).json(),
      status: async (...args) => (await call(...args)).status,
      upload: (path, name, bytes, operation = 'file') => call(operation, path, bytes, { 'X-Filename': encodeURIComponent(name) }),
    }
  }

  return {
    url, directory, send, enter,
    files: join(directory, 'files'),
    signUp: username => enter('register', { username, password }),
    restart() {
      app.close()
      app = openApp({ directory, demo: false, ...options })
    },
    async stop() {
      await new Promise(resolve => {server.close(resolve)})
      app.close()
      rmSync(directory, { recursive: true, force: true })
    },
  }
}
