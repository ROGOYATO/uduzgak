import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'

const maxFile = 20 * 1024 * 1024
const columns = 'id, author, created, message, meeting, filename, length(content) AS size'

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

export function teamService(path, key) {
  if (!/^[\u0021-\u007E]{20,128}$/.test(key)) {throw new Error('TEAM_KEY requires 20–128 printable non-space ASCII characters')}
  const auth = Buffer.from('Bearer ' + key)
  const db = new DatabaseSync(path)
  db.exec(`
    CREATE TABLE IF NOT EXISTS channels (name TEXT PRIMARY KEY);
    INSERT OR IGNORE INTO channels VALUES ('general');
    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY, channel TEXT REFERENCES channels(name), author TEXT NOT NULL,
      created INTEGER NOT NULL, message TEXT, meeting TEXT, filename TEXT, content BLOB
    );
    CREATE INDEX IF NOT EXISTS channel_posts ON posts(channel, id);
  `)
  let uploading = false

  async function handle(req, res) {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    const supplied = Buffer.from(req.headers.authorization ?? '')
    if (auth.length !== supplied.length || !timingSafeEqual(auth, supplied)) {reject(401)}
    const { pathname, searchParams } = new URL(req.url, 'http://localhost')
    function json(data) {
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify(data))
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
    const channel = pathname.match(/^\/team\/channels\/([a-z0-9_-]+)$/)?.[1]
    if (!channel || !db.prepare('SELECT 1 FROM channels WHERE name = ?').get(channel)) {reject(404)}
    if (req.method === 'GET') {
      const cursor = Number(searchParams.get('before') ?? Number.MAX_SAFE_INTEGER)
      if (!Number.isSafeInteger(cursor)) {reject(400)}
      return json(db.prepare('SELECT ' + columns + ' FROM posts WHERE channel = ? AND id < ? ORDER BY id DESC LIMIT 60')
        .all(channel, cursor).reverse())
    }
    if (req.method !== 'POST') {reject(405)}
    let payload
    let bytes = null
    let name = null
    let message = null
    let meeting = null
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
      if (payload?.meet === true) {meeting = 'uduzgak-' + randomUUID()}
      else {message = field(payload?.message, 4000)}
    }
    const author = field(payload.author, 60)
    const result = db.prepare('INSERT INTO posts(channel,author,created,message,meeting,filename,content) VALUES(?,?,?,?,?,?,?)')
      .run(channel, author, Date.now(), message, meeting, name, bytes)
    json(db.prepare('SELECT ' + columns + ' FROM posts WHERE id = ?').get(result.lastInsertRowid))
  }

  return {
    close: () => db.close(),
    handle(req, res) {
      void handle(req, res).catch(/** @param {unknown} error */ error => {
        res.statusCode = error && typeof error === 'object' && 'status' in error && typeof error.status === 'number' ? error.status : 500
        res.end()
      })
    },
  }
}

export function openTeam() {
  const directory = process.env.TEAM_DIR || join(homedir(), '.uduzgak')
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const key = process.env.TEAM_KEY || randomBytes(24).toString('base64url')
  if (!process.env.TEAM_KEY) {process.stdout.write('Temporary team key (private): ' + key + '\n')}
  return teamService(join(directory, 'team.sqlite'), key)
}
