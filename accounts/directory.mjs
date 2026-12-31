import { lookup } from 'node:dns'
import { get } from 'node:https'
import { BlockList, isIP } from 'node:net'
import { newId, readId } from '../shared/ids.mjs'
import { reject } from '../server/http.mjs'

const maxServers = 20
const maxFolders = 1000

const internal = new BlockList()
for (const [network, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]]) {internal.addSubnet(network, bits, 'ipv4')}
// Only 2000::/3 is public. These are the rest, and the ranges inside it that can lead back to IPv4 addresses.
for (const [network, bits] of [['::', 3], ['4000::', 2], ['8000::', 1], ['2001::', 32], ['2002::', 16]]) {internal.addSubnet(network, bits, 'ipv6')}

/** Resolves names for the check below, but never to a machine in our own network. */
function lookupPublic(name, options, done) {
  lookup(name, { ...options, all: true }, (error, found = []) => {
    if (error) {return done(error)}
    if (!found.length || found.some(({ address, family }) => internal.check(address, family === 6 ? 'ipv6' : 'ipv4'))) {return done(new Error('Not a public address'))}
    return options.all ? done(null, found) : done(null, found[0].address, found[0].family)
  })
}

/** Whether a server answers from here, which is outside the network of its owner. */
function answers(address) {
  const { hostname, protocol } = new URL(address)
  if (protocol !== 'https:' || isIP(hostname.replaceAll(/[[\]]/g, ''))) {return false}
  return new Promise(resolve => {
    const request = get(address + '/api/hello', { lookup: lookupPublic, signal: AbortSignal.timeout(8000), agent: false }, response => {
      let text = ''
      response.setEncoding('utf8')
      response.on('data', chunk => {
        text += chunk
        if (text.length > 1000) {response.destroy()}
      })
      response.on('close', () => resolve(response.statusCode === 200 && text.includes('"uduzgak"')))
    })
    request.on('error', () => resolve(false))
  })
}

function readAddress(value) {
  let url
  try {url = new URL(value)} catch {reject(400, 'That is not an address. Use one like https://files.example.com.')}
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) {reject(400, 'The address has to start with https://.')}
  if (url.pathname !== '/' || url.search || url.hash || url.username || url.password) {reject(400, 'Use only the address, without anything after it.')}
  return url.origin
}

/** Which server has which folder. It holds no names, passwords or people, because the servers know those. */
export function openDirectory(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS servers (
      id TEXT PRIMARY KEY, address TEXT NOT NULL, owner TEXT NOT NULL REFERENCES users(username)
    );
    CREATE TABLE IF NOT EXISTS folders (
      id TEXT PRIMARY KEY, server TEXT NOT NULL REFERENCES servers(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS server_owner ON servers(owner);
    CREATE INDEX IF NOT EXISTS folder_server ON folders(server);
  `)
  const serverRow = db.prepare('SELECT id,address,owner FROM servers WHERE id=?')
  const folderRow = db.prepare('SELECT folders.id,server,address FROM folders JOIN servers ON servers.id=server WHERE folders.id=?')

  function owned(id, user) {
    const server = typeof id === 'string' ? serverRow.get(id) : undefined
    return server?.owner === user ? server : reject(404, 'That is not one of your servers.')
  }

  function checkRoom(server) {
    if (db.prepare('SELECT count(*) AS n FROM folders WHERE server=?').get(server).n >= maxFolders) {reject(409, 'A server can share up to ' + maxFolders + ' folders.')}
  }

  function insert(statement, ...values) {
    for (;;) {
      const id = newId()
      if (db.prepare(statement).run(id, ...values).changes) {return id}
    }
  }

  return {
    addServer(address, user) {
      if (db.prepare('SELECT count(*) AS n FROM servers WHERE owner=?').get(user).n >= maxServers) {reject(409, 'An account can have up to ' + maxServers + ' servers.')}
      return insert('INSERT OR IGNORE INTO servers VALUES (?,?,?)', address, user)
    },
    readAddress,
    hasServer: id => Boolean(serverRow.get(id)),
    embedded: () => db.prepare("SELECT id FROM servers WHERE address='/servers/' || id").all().map(row => row.id),
    setAddress(id, address, user) {
      owned(id, user)
      db.prepare('UPDATE servers SET address=? WHERE id=?').run(address, id)
    },
    /** Their files stay on the disk. */
    removeServersOf(user) {db.prepare('DELETE FROM servers WHERE owner=?').run(user)},
    removeServer(id, user) {
      owned(id, user)
      db.prepare('DELETE FROM servers WHERE id=?').run(id)
    },
    addFolder(server, user) {
      owned(server, user)
      checkRoom(server)
      return insert('INSERT OR IGNORE INTO folders VALUES (?,?)', server)
    },
    moveFolder(id, server, user) {
      owned(server, user)
      owned(folderRow.get(readId(id) ?? '')?.server, user)
      checkRoom(server)
      db.prepare('UPDATE folders SET server=? WHERE id=?').run(server, id)
    },
    places(folders, user) {
      return {
        servers: db.prepare('SELECT id,address FROM servers WHERE owner=? ORDER BY rowid').all(user),
        folders: folders.flatMap(id => folderRow.get(id) ?? []),
      }
    },
    async reachable(id, user) {return answers(owned(id, user).address)},
  }
}
