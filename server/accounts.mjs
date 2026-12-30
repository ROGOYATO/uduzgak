import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { localRequest } from './demo-team.mjs'
import { readPublication } from './folder-publication.mjs'
import { sharedFolders } from './shared-folders.mjs'
import { DatabaseSync } from 'node:sqlite'
import { promisify } from 'node:util'

const derive = promisify(scrypt)
const lifetime = 30 * 24 * 60 * 60
const digest = value => createHash('sha256').update(value).digest('hex')

function reject(status) {
  throw Object.assign(new Error('Account request failed'), { status })
}

async function readForm(req) {
  if (req.headers['content-type'] !== 'application/json') {reject(415)}
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 4096) {reject(413)}
    chunks.push(chunk)
  }
  try {return JSON.parse(Buffer.concat(chunks).toString()) ?? {}} catch {reject(400)}
}

function createLimiter() {
  const attempts = new Map()
  return address => {
    const now = Date.now()
    for (const [key, value] of attempts) {
      if (value.until <= now) {attempts.delete(key)}
    }
    const slot = attempts.get(address) ?? { count: 0, until: now + 60_000 }
    if (++slot.count > 20 || attempts.size >= 4096) {reject(429)}
    attempts.set(address, slot)
  }
}

export function withAccounts(service, path, createTeam) {
  const db = new DatabaseSync(path)
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      username TEXT PRIMARY KEY, salt BLOB NOT NULL, password_hash BLOB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS account_ids (
      username TEXT PRIMARY KEY REFERENCES users(username), id TEXT NOT NULL UNIQUE
    );
    CREATE TABLE IF NOT EXISTS memberships (
      username TEXT REFERENCES users(username), team TEXT NOT NULL, PRIMARY KEY(username, team)
    );
    CREATE TABLE IF NOT EXISTS sessions (
      hash TEXT PRIMARY KEY, username TEXT REFERENCES users(username), expires INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS team_members ON memberships(team, username);
    CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
  `)
  const assignId = db.prepare('INSERT INTO account_ids VALUES (?,?)')
  for (const row of db.prepare('SELECT username FROM users EXCEPT SELECT username FROM account_ids').all()) {
    assignId.run(row.username, randomUUID())
  }
  const teams = service.teams ?? [service]
  const folders = sharedFolders(db, path, teams, createTeam)
  const limit = createLimiter()
  let pending = 0
  const publishing = new Set()

  function invitedTeam(key) {
    if (typeof key !== 'string' || !/^[\u0021-\u007E]{20,128}$/.test(key)) {reject(403)}
    const team = teams.find(entry => entry.matchesKey('Bearer ' + key))
    if (!team) {reject(403)}
    return team
  }

  async function authenticate(action, form) {
    const login = typeof form.username === 'string' ? form.username.trim().toLowerCase() : ''
    const byId = action === 'login' && /^[a-f0-9-]{36}$/.test(login)
    const username = byId ? db.prepare('SELECT username FROM account_ids WHERE id=?').get(login)?.username : login
    const password = form.password
    if ((!byId && !/^[a-z0-9][a-z0-9._-]{2,31}$/.test(login)) ||
      typeof password !== 'string' || password.length < 12 || password.length > 256) {reject(400)}
    const invite = action === 'register' && form.key !== undefined && form.key !== '' ? invitedTeam(form.key) : null
    const existing = username && db.prepare('SELECT * FROM users WHERE username=?').get(username)
    const salt = existing?.salt ?? randomBytes(16)
    if (pending >= 3) {reject(429)}
    pending++
    let hash
    try {
      hash = await derive(password, salt, 64, { N: 65_536, r: 8, p: 2, maxmem: 96 * 1024 * 1024 })
    } finally {pending--}
    if (action === 'register') {
      db.exec('BEGIN IMMEDIATE')
      try {
        const added = db.prepare('INSERT OR IGNORE INTO users VALUES (?,?,?)').run(username, salt, hash)
        if (!added.changes) {reject(409)}
        assignId.run(username, randomUUID())
        if (invite) {db.prepare('INSERT INTO memberships VALUES (?,?)').run(username, invite.info.id)}
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    } else if (!existing || !timingSafeEqual(hash, existing.password_hash)) {reject(401)}
    return username
  }

  async function handle(req, res) {
    const host = req.headers.host
    const origin = req.headers.origin
    const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host ?? '')
    const secure = origin === 'https://' + host
    if (req.headers['x-uduzgak'] !== '1' || !host ||
      (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') ||
      ((origin || req.method !== 'GET') && !secure && !(local && origin === 'http://' + host))) {reject(403)}
    const token = req.headers.cookie?.match(/(?:^|;\s*)uduzgak_session=([\w-]{43})(?:;|$)/)?.[1]
    const previous = token && digest(token)
    let user = previous && db.prepare('SELECT username FROM sessions WHERE hash=? AND expires>?').get(previous, Date.now())?.username
    const action = req.url.match(/^\/team\/account(?:\/(register|login|logout|join|leave|create|request|publish))?$/)
    if (!action) {
      if (!user || user !== req.headers['x-account']) {reject(401)}
      const target = folders.open(req.headers['x-team'], user)
      if (req.url === '/team/members' || req.url === '/team/access') {
        if (req.method === 'POST' && req.url === '/team/access') {
          limit(req.socket.remoteAddress)
          target.change(await readForm(req))
        } else if (req.method !== 'GET') {reject(405)}
        const members = target.members()
        res.setHeader('Content-Type', 'application/json')
        return res.end(JSON.stringify(req.url === '/team/members' ? members.filter(row => !row.pending).map(row => row.username) : members))
      }
      return target.content().handle(req, res, user)
    }
    let created
    const operation = action[1]
    if (req.method !== (operation ? 'POST' : 'GET')) {reject(405)}
    function cookie(value, age) {
      res.setHeader('Set-Cookie', 'uduzgak_session=' + value + '; Path=/team/; HttpOnly; SameSite=Strict; Max-Age=' + age + (secure ? '; Secure' : ''))
    }
    if (operation === 'publish') {
      if (!user || user !== req.headers['x-account']) {reject(401)}
      limit(req.socket.remoteAddress)
      if (publishing.has(user) || publishing.size >= 3) {reject(429)}
      publishing.add(user)
      try {
        const batch = await readPublication(req)
        if (!db.prepare('SELECT 1 FROM sessions WHERE hash=? AND expires>?').get(previous, Date.now())) {reject(401)}
        created = folders.publish(user, batch)
      } finally {publishing.delete(user)}
    } else if (operation) {
      if (operation !== 'logout' && operation !== 'leave') {limit(req.socket.remoteAddress)}
      const form = await readForm(req)
      if (operation === 'login' || operation === 'register') {
        if (operation === 'register' && !form.key && !localRequest(req) && process.env.TEAM_OPEN_REGISTRATION !== '1') {reject(403)}
        const username = await authenticate(operation, form)
        const session = randomBytes(32).toString('base64url')
        db.prepare('DELETE FROM sessions WHERE hash=? OR expires<=?').run(previous ?? '', Date.now())
        db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(digest(session), username, Date.now() + lifetime * 1000)
        cookie(session, lifetime)
        user = username
      } else if (operation === 'logout') {
        if (previous) {db.prepare('DELETE FROM sessions WHERE hash=?').run(previous)}
        cookie('', 0)
        user = undefined
      } else {
        if (!user || user !== form.username) {reject(401)}
        if (operation === 'request') {
          folders.request(user, form.team)
        } else if (operation === 'create') {
          created = folders.create(user, form.name, form.parent)
        } else if (operation === 'join') {
          const team = invitedTeam(form.key)
          db.prepare('INSERT OR IGNORE INTO memberships VALUES (?,?)').run(user, team.info.id)
        } else {
          if (typeof form.team !== 'string') {reject(400)}
          db.prepare('DELETE FROM memberships WHERE username=? AND team=?').run(user, form.team)
        }
      }
    }
    const joined = user ? folders.list(user) : []
    res.setHeader('Content-Type', 'application/json')
    const userId = user ? db.prepare('SELECT id FROM account_ids WHERE username=?').get(user).id : undefined
    res.end(JSON.stringify({ username: user ?? null, userId, teams: joined, created }))
  }

  return {
    close() {folders.close(); service.close(); db.close()},
    handle(req, res) {
      res.setHeader('Cache-Control', 'no-store')
      void handle(req, res).catch(/** @param {unknown} error */ error => {
        const status = error && typeof error === 'object' && 'status' in error ? error.status : undefined
        res.writeHead(typeof status === 'number' ? status : 500).end()
      })
    },
  }
}
