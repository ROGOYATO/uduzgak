import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { openHost } from './host.mjs'

/** The server add-on: keeps files on this computer for one owner, and offers folders to others. */
const { UDUZGAK_APP, UDUZGAK_ADDRESS, UDUZGAK_FILES, UDUZGAK_SETTINGS, HOST = '127.0.0.1' } = process.env
const port = Number(process.env.PORT || 4180)

function print(text) {process.stdout.write(text + '\n')}

function originOf(name, value) {
  try {return new URL(value).origin}
  catch {throw new Error('Set ' + name + ' to a full address, like https://example.com')}
}

const app = originOf('UDUZGAK_APP', UDUZGAK_APP)
const address = UDUZGAK_ADDRESS ? originOf('UDUZGAK_ADDRESS', UDUZGAK_ADDRESS) : 'http://localhost:' + port
const base = join(homedir(), 'uduzgak-server')

async function accountKey() {
  for (;;) {
    try {
      const response = await fetch(app + '/api/key')
      if (response.ok) {return (await response.json()).key}
    } catch { /* Try again below. */ }
    print('Waiting for ' + app + '…')
    await new Promise(resolve => {setTimeout(resolve, 5000)})
  }
}

const settings = join(UDUZGAK_SETTINGS || join(base, 'settings'), 'server.json')
const host = openHost({
  // Once it has an owner it knows the key, and starts without the account service.
  app, key: existsSync(settings) ? undefined : await accountKey(),
  directory: UDUZGAK_FILES || join(base, 'files'),
  settings,
})
const server = createServer((req, res) => {void host.handle(req, res, req.url)})
server.listen(port, HOST, () => {
  print('uduzgak server runs on ' + address)
  if (host.claimed) {print('It belongs to ' + host.claimed.owner + '.')}
  else {print('Open this link to connect it to your account:\n\n  ' + app + '/#setup=' + host.code + '&address=' + encodeURIComponent(address) + '\n')}
})
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    host.close()
    server.close()
    server.closeAllConnections()
  })
}
