import { createHash } from 'node:crypto'

const MiB = 1024 * 1024

function reject(status = 400) {
  throw Object.assign(new Error('Invalid folder upload'), { status })
}

function name(value, max = 120) {
  if (typeof value !== 'string' || !value.trim() || value.trim() !== value ||
    value.length > max || /[\p{C}/]/u.test(value)) {reject()}
}

// The JSON prefix describes the tree. File bytes follow in the same order as its file entries.
export async function readPublication(req) {
  if (req.headers['content-type'] !== 'application/octet-stream') {reject(415)}
  const prefix = Number(req.headers['x-manifest-size'])
  if (!Number.isSafeInteger(prefix) || prefix < 1) {reject()}
  if (prefix > 4 * MiB || Number(req.headers['content-length']) > 64 * MiB) {reject(413)}
  const chunks = []
  let length = 0
  for await (const chunk of req) {
    length += chunk.length
    if (length > 64 * MiB) {reject(413)}
    chunks.push(chunk)
  }
  const body = Buffer.concat(chunks)
  let data
  try {data = JSON.parse(body.toString('utf8', 0, prefix))} catch {reject()}
  if (typeof data?.request !== 'string' || !/^[a-f0-9-]{36}$/.test(data.request) ||
    !Array.isArray(data.folders) || !data.folders.length || data.folders.length > 100) {reject()}
  let offset = prefix
  let count = 0
  const paths = new Set()
  for (const [index, folder] of data.folders.entries()) {
    name(folder?.name, 80)
    if (!Array.isArray(folder.items) || (index === 0 ? folder.parent !== null :
      !Number.isInteger(folder.parent) || folder.parent < 0 || folder.parent >= index)) {reject()}
    const path = folder.parent + '/' + folder.name
    if (paths.has(path)) {reject()}
    paths.add(path)
    const names = new Set()
    for (const item of folder.items) {
      if (++count > 10_000) {reject(413)}
      name(item?.name, item?.kind === 'file' ? 255 : 120)
      if (item.kind === 'file') {
        if (!Number.isSafeInteger(item.size) || item.size < 0 || item.size > 20 * MiB) {reject()}
        item.bytes = body.subarray(offset, offset + item.size)
        offset += item.size
        continue
      }
      if (!['note','doc','list'].includes(item.kind)) {reject()}
      const key = item.kind + '/' + item.name
      if (names.has(key)) {reject()}
      names.add(key)
      if (item.kind === 'list') {
        if (!Array.isArray(item.tasks)) {reject()}
        for (const task of item.tasks) {
          if (typeof task?.title !== 'string' || !task.title.trim() ||
            task.title.length > 300 || typeof task.done !== 'boolean') {reject()}
        }
      } else if (typeof item.content !== 'string' || Buffer.byteLength(JSON.stringify(item.content)) > MiB - 128) {reject()}
    }
  }
  if (offset !== length) {reject()}
  return { request: data.request, folders: data.folders, digest: createHash('sha256').update(body).digest('hex') }
}

export function seedFolder(db, user, items) {
  const addItem = db.prepare('INSERT INTO items(kind,name,content) VALUES (?,?,?)')
  const addTask = db.prepare('INSERT INTO tasks(list_id,title,done) VALUES (?,?,?)')
  const addFile = db.prepare('INSERT INTO posts(author,created,filename,content) VALUES (?,?,?,?)')
  db.exec('BEGIN IMMEDIATE')
  try {
    for (const item of items) {
      if (item.kind === 'file') {
        addFile.run(user, Date.now(), item.name, item.bytes)
        continue
      }
      const id = addItem.run(item.kind, item.name, item.kind === 'list' ? '' : item.content).lastInsertRowid
      if (item.kind === 'list') {
        for (const task of item.tasks) {addTask.run(id, task.title, Number(task.done))}
      }
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
