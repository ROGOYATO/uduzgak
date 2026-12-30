import { seedFolder } from './folder-publication.mjs'
import { withAccounts } from './accounts.mjs'
import { withDemoTeam } from './demo-team.mjs'
import { createMeetings } from './meet.mjs'
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'

const maxFile = 20 * 1024 * 1024
const columns = 'id, author, created, message, filename, length(content) AS size'

function reject(status) {
  throw Object.assign(new Error('Invalid team request'), { status })
}

async function read(req, limit) {
  if (+req.headers['content-length'] > limit) {reject(413)}
  let length = 0
  const chunks = []
  for await (const chunk of req) {
    length += chunk.length
    if (length > limit) {reject(413)}
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

function field(value, limit) {
  if (typeof value !== 'string' || !value.trim() || value.length > limit) {reject(400)}
  return value.trim()
}

export function teamService(path, key, teamName = 'My team', identity = randomUUID(), empty = false) {
  if (!/^[\u0021-\u007E]{20,128}$/.test(key)) {throw new Error('TEAM_KEY requires 20–128 printable non-space ASCII characters')}
  const auth = Buffer.from('Bearer ' + key)
  function matchesKey(header) {
    const supplied = Buffer.from(header ?? '')
    return auth.length === supplied.length && timingSafeEqual(auth, supplied)
  }
  const accepts = req => matchesKey(req.headers.authorization)
  const meetings = createMeetings()
  const db = new DatabaseSync(path)
  db.exec(`
    CREATE TABLE IF NOT EXISTS identity (id TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('list','note','doc')),
      name TEXT NOT NULL, content TEXT NOT NULL DEFAULT '', revision INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, done INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS display_names (path TEXT PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS channels (name TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY, channel TEXT REFERENCES channels(name), author TEXT NOT NULL,
      created INTEGER NOT NULL, message TEXT, filename TEXT, content BLOB
    );
    CREATE INDEX IF NOT EXISTS folder_files ON posts(id) WHERE filename IS NOT NULL;
    CREATE INDEX IF NOT EXISTS channel_posts ON posts(channel, id);
  `)
  if (!empty) {db.exec("INSERT OR IGNORE INTO channels VALUES ('general')")}
  if (!db.prepare('PRAGMA table_info(tasks)').all().some(row => row.name === 'list_id')) {
    db.exec('ALTER TABLE tasks ADD COLUMN list_id INTEGER REFERENCES items(id)')
  }
  db.exec('CREATE INDEX IF NOT EXISTS list_tasks ON tasks(list_id,done,id)')
  db.prepare('INSERT INTO identity SELECT ? WHERE NOT EXISTS (SELECT 1 FROM identity)').run(identity)
  const { id } = db.prepare('SELECT id FROM identity').get()
  let uploading = false

  function directory() {
    const names = new Map(db.prepare('SELECT path,name FROM display_names').all().map(row => [row.path, row.name]))
    const entries = [{ path: 'people', kind: 'people', name: names.get('people') ?? 'People' }]
    if (!empty || db.prepare('SELECT 1 FROM tasks WHERE list_id IS NULL LIMIT 1').get()) {
      entries.push({ path: 'tasks', kind: 'list', name: names.get('tasks') ?? 'Tasks' })
    }
    for (const row of db.prepare('SELECT id,kind,name FROM items ORDER BY id').iterate()) {
      const path = (row.kind === 'list' ? 'tasks/' : 'page/') + row.id
      entries.push({ path, kind: row.kind, name: row.name })
    }
    for (const row of db.prepare('SELECT name FROM channels ORDER BY rowid').iterate()) {
      const path = 'chat/' + row.name
      const name = names.get(path) ?? (row.name === 'general' && !empty ? 'Chat' : row.name)
      entries.push({ path, kind: 'chat', name })
    }
    return entries
  }

  function setName(path, name) {
    db.prepare('INSERT OR REPLACE INTO display_names VALUES (?,?)').run(path, name)
  }

  async function handle(req, res, member) {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    if ((!member && !accepts(req)) || (req.headers['x-team'] && req.headers['x-team'] !== id)) {reject(401)}
    const { pathname, searchParams } = new URL(req.url, 'http://localhost')
    function json(data) {
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify(data))
    }
    if (pathname === '/team/info' && req.method === 'GET') {return json({ id, name: teamName })}
    if (pathname === '/team/files' && req.method === 'GET') {
      return json(db.prepare('SELECT channel, ' + columns + ' FROM posts WHERE filename IS NOT NULL ORDER BY id DESC').all())
    }
    if (pathname === '/team/directory' && req.method === 'GET') {
      return json({
        entries: directory(),
        files: db.prepare('SELECT channel, ' + columns + ' FROM posts WHERE filename IS NOT NULL ORDER BY id DESC').all(),
      })
    }
    if ((pathname === '/team/items' || pathname === '/team/rename') && req.method === 'POST') {
      const data = await read(req, 4096)
      let item
      try {item = JSON.parse(data.toString())} catch {reject(400)}
      const name = field(item?.name, 120)
      if (/[\p{C}/]/u.test(name)) {reject(400)}
      const entries = directory()
      const target = pathname === '/team/rename' ? entries.find(entry => entry.path === item.path) : undefined
      if (pathname === '/team/rename' && !target) {reject(404)}
      const kind = target?.kind ?? item.kind
      if (entries.some(entry => entry !== target && entry.kind === kind && entry.name === name)) {reject(409)}
      if (target) {
        const id = target.path.match(/^(?:page|tasks)\/(\d+)$/)?.[1]
        if (id) {db.prepare('UPDATE items SET name=? WHERE id=?').run(name, Number(id))}
        else {setName(target.path, name)}
        return json({ ...target, name })
      }
      if (kind === 'chat') {
        const channel = randomUUID()
        db.exec('BEGIN IMMEDIATE')
        try {
          db.prepare('INSERT INTO channels VALUES (?)').run(channel)
          setName('chat/' + channel, name)
          db.exec('COMMIT')
        } catch (error) {
          db.exec('ROLLBACK')
          throw error
        }
        return json({ path: 'chat/' + channel })
      }
      if (!['list','note','doc'].includes(kind)) {reject(400)}
      const result = db.prepare('INSERT INTO items(kind,name) VALUES (?,?)').run(item.kind, name)
      return json({ id: result.lastInsertRowid, path: (kind === 'list' ? 'tasks/' : 'page/') + result.lastInsertRowid })
    }
    const page = pathname.match(/^\/team\/pages\/(\d+)$/)
    if (page) {
      const id = Number(page[1])
      const find = db.prepare("SELECT name,kind,content,revision FROM items WHERE id=? AND kind IN ('doc','note')")
      if (!find.get(id)) {reject(404)}
      if (req.method === 'POST') {
        const body = await read(req, 1024 * 1024)
        let update
        try {update = JSON.parse(body.toString())} catch {reject(400)}
        if (typeof update?.content !== 'string' || !Number.isSafeInteger(update.revision)) {reject(400)}
        const result = db.prepare('UPDATE items SET content=?, revision=revision+1 WHERE id=? AND revision=?')
          .run(update.content, id, update.revision)
        if (!result.changes) {reject(409)}
      } else if (req.method !== 'GET') {reject(405)}
      return json(find.get(id))
    }
    const tasks = pathname.match(/^\/team\/tasks(?:\/(\d+))?$/)
    if (tasks) {
      const list = tasks[1] ? Number(tasks[1]) : null
      if (list !== null && !db.prepare("SELECT id FROM items WHERE id=? AND kind='list'").get(list)) {reject(404)}
      if (req.method === 'POST') {
        const input = await read(req, 4096)
        let change
        try {change = JSON.parse(input.toString())} catch {reject(400)}
        if (change?.action === 'add') {
          db.prepare('INSERT INTO tasks(title,list_id) VALUES (?,?)').run(field(change.title, 300), list)
        } else {
          if (!Number.isSafeInteger(change?.id)) {reject(400)}
          let result
          if (change.action === 'delete') {
            result = db.prepare('DELETE FROM tasks WHERE id = ? AND list_id IS ?').run(change.id, list)
          } else if (change.action === 'set' && typeof change.done === 'boolean') {
            result = db.prepare('UPDATE tasks SET done = ? WHERE id = ? AND list_id IS ?').run(Number(change.done), change.id, list)
          } else {reject(400)}
          if (!result.changes) {reject(404)}
        }
      } else if (req.method !== 'GET') {reject(405)}
      return json(db.prepare('SELECT id,title,done FROM tasks WHERE list_id IS ? ORDER BY done,id').all(list))
    }
    if (pathname === '/team/channels') {
      if (req.method === 'POST') {
        const name = (await read(req, 48)).toString().trim().toLowerCase()
        if (!/^[a-z0-9][a-z0-9_-]{0,39}$/.test(name)) {reject(400)}
        db.prepare('INSERT OR IGNORE INTO channels VALUES (?)').run(name)
      } else if (req.method !== 'GET') {reject(405)}
      return json(db.prepare('SELECT name FROM channels ORDER BY rowid').all().map(row => row.name))
    }
    const file = pathname.match(/^\/team\/files\/(\d+)$/)
    if (file && req.method === 'GET') {
      const entry = db.prepare('SELECT content FROM posts WHERE id = ?').get(Number(file[1]))
      if (!entry?.content) {reject(404)}
      res.setHeader('Content-Disposition', 'attachment')
      res.setHeader('Content-Type', 'application/octet-stream')
      return res.end(entry.content)
    }
    const route = pathname.match(/^\/team\/channels\/([a-z0-9_-]+)(\/meet)?$/)
    const channel = route?.[1] ?? null
    if (pathname === '/team/files') {
      if (req.method !== 'POST') {reject(405)}
      if (req.headers['content-type'] !== 'application/octet-stream') {reject(415)}
    } else if (!channel || !db.prepare('SELECT 1 FROM channels WHERE name = ?').get(channel)) {reject(404)}
    if (route?.[2]) {
      if (req.method !== 'POST') {reject(405)}
      const body = await read(req, 200_000)
      let input
      try {input = JSON.parse(body.toString())} catch {reject(400)}
      if (member && input?.action === 'join') {input.author = member}
      return json(meetings.exchange(channel, input))
    }
    if (req.method === 'GET') {
      res.setHeader('X-Meet-Count', String(meetings.count(channel)))
      const cursor = Number(searchParams.get('before') ?? Number.MAX_SAFE_INTEGER)
      if (!Number.isSafeInteger(cursor)) {reject(400)}
      return json(db.prepare('SELECT ' + columns + ' FROM posts WHERE channel = ? AND (message IS NOT NULL OR filename IS NOT NULL) AND id < ? ORDER BY id DESC LIMIT 60')
        .all(channel, cursor).reverse())
    }
    if (req.method !== 'POST') {reject(405)}
    let payload
    let bytes = null
    let name = null
    let message = null
    if (req.headers['content-type'] === 'application/octet-stream') {
      if (uploading) {reject(429)}
      uploading = true
      try {
        if (db.prepare('SELECT coalesce(sum(length(content)),0) AS total FROM posts').get().total + Number(req.headers['content-length'] ?? maxFile) > 512 * 1024 * 1024) {reject(413)}
        bytes = await read(req, maxFile)
      } finally {uploading = false}
      try {
        payload = { author: decodeURIComponent(req.headers['x-author'] ?? '') }
        name = field(decodeURIComponent(req.headers['x-filename'] ?? ''), 255)
      } catch {reject(400)}
    } else {
      const input = await read(req, 20_000)
      try {payload = JSON.parse(input.toString())} catch {reject(400)}
      message = field(payload?.message, 4000)
    }
    const author = member ?? field(payload.author, 60)
    const result = db.prepare('INSERT INTO posts(channel,author,created,message,filename,content) VALUES(?,?,?,?,?,?)')
      .run(channel, author, Date.now(), message, name, bytes)
    json(db.prepare('SELECT ' + columns + ' FROM posts WHERE id = ?').get(result.lastInsertRowid))
  }

  return {
    info: { id, name: teamName },
    matchesKey,
    seed(user, items) {seedFolder(db, user, items)},
    accepts,
    close() {meetings.close(); db.close()},
    handle(req, res, member) {
      void handle(req, res, member).catch(/** @param {unknown} error */ error => {
        res.statusCode = error && typeof error === 'object' && 'status' in error && typeof error.status === 'number' ? error.status : 500
        res.end()
      })
    },
  }
}

export function teamDirectory(directory, keys) {
  if (!keys || typeof keys !== 'object' || Array.isArray(keys)) {throw new Error('Expected a TEAM_KEYS object')}
  const entries = Object.entries(keys)
  if (!entries.length || new Set(Object.values(keys)).size !== entries.length) {throw new Error('Supply distinct team keys')}
  const teams = []
  try {
    for (const [name, key] of entries) {
      if (!name || name !== name.trim() || Buffer.byteLength(name) > 80 || /\p{C}/u.test(name) || typeof key !== 'string') {
        throw new Error('Invalid team configuration')
      }
      const filename = 'team-' + Buffer.from(name).toString('hex') + '.sqlite'
      teams.push(teamService(join(directory, filename), key, name))
    }
  } catch (error) {
    for (const team of teams) {team.close()}
    throw error
  }
  return {
    teams,
    close() {for (const team of teams) {team.close()}},
    handle(req, res) {
      const team = teams.find(entry => entry.accepts(req))
      if (team) {return team.handle(req, res)}
      res.writeHead(401, { 'Cache-Control': 'no-store' }).end()
    },
  }
}

export function openTeam() {
  const directory = process.env.TEAM_DIR || join(homedir(), '.uduzgak')
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const service = openConfiguredTeam(directory)
  try {
    return withDemoTeam(withAccounts(service, join(directory, 'accounts.sqlite'), teamService), teamService)
  } catch (error) {
    service.close()
    throw error
  }
}

function openConfiguredTeam(directory) {
  if (process.env.TEAM_KEYS) {
    let keys
    try {keys = JSON.parse(process.env.TEAM_KEYS)} catch {throw new Error('Invalid TEAM_KEYS JSON')}
    return teamDirectory(directory, keys)
  }
  const key = process.env.TEAM_KEY || randomBytes(24).toString('base64url')
  if (!process.env.TEAM_KEY) {process.stdout.write('Temporary team key (private): ' + key + '\n')}
  return teamService(join(directory, 'team.sqlite'), key)
}
