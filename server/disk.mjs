import { randomUUID } from 'node:crypto'
import { appendFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, statfsSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { kindOf } from '../shared/file-kinds.mjs'
import { reject } from './http.mjs'

// The server file only means something in the root folder, and lists of folders belong to the app.
function kindOfEntry(entry, path) {
  const kind = kindOf(entry.name)
  if (!entry.isDirectory() && (kind === 'folders' || (kind === 'server' && path.length !== 1))) {return 'file'}
  return entry.isDirectory() && kind !== 'chat' ? 'folder' : kind
}

function taken(path) {
  return reject(409, '“' + path.at(-1) + '” already exists here.')
}

/** The root folder of one person. Paths are lists of names that start with the username. */
export function openDisk(root, owner) {
  mkdirSync(root, { recursive: true, mode: 0o700 })
  const locate = ([home, ...names]) => home === owner ? join(root, ...names) : join(root, home, ...names)

  function entries(path) {
    return readdirSync(locate(path), { withFileTypes: true })
      .filter(entry => !entry.name.startsWith('.') && (entry.isDirectory() || entry.isFile()))
      .map(entry => ({ name: entry.name, kind: kindOfEntry(entry, path) }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
  }

  function move(from, to) {
    const renamesCase = locate(from).toLowerCase() === locate(to).toLowerCase()
    if (!renamesCase && existsSync(locate(to))) {taken(to)}
    renameSync(locate(from), locate(to))
  }

  return {
    entries,
    move,
    /** Matches names exactly. A case-insensitive disk must not offer a second spelling that skips sharing rules. */
    kind(path) {
      let kind = path[0] === owner ? 'folder' : undefined
      for (const [index, name] of path.entries()) {
        if (!index) {continue}
        if (kind !== 'folder' && kind !== 'chat') {return}
        kind = entries(path.slice(0, index)).find(entry => entry.name === name)?.kind
        if (!kind) {return}
      }
      return kind
    },
    exists: path => existsSync(locate(path)),
    stat(path) {
      const { size, mtimeMs } = lstatSync(locate(path))
      return { size, modified: Math.round(mtimeMs) }
    },
    read: path => readFileSync(locate(path)),
    append(path, text) {appendFileSync(locate(path), text)},
    /** Replaces the file in one step, so a crash cannot leave half of it. */
    write(path, data) {
      const target = locate(path)
      const temporary = join(dirname(target), '.' + randomUUID())
      writeFileSync(temporary, data)
      renameSync(temporary, target)
    },
    create(path, data) {
      try {writeFileSync(locate(path), data, { flag: 'wx' })}
      catch (error) {if (error.code === 'EEXIST') {taken(path)} throw error}
    },
    makeFolder(path) {
      try {mkdirSync(locate(path))}
      catch (error) {if (error.code === 'EEXIST') {taken(path)} throw error}
    },
    ensureFolder(path) {mkdirSync(locate(path), { recursive: true })},
    /** Moves the item to .trash in the root folder and returns its place there. Nothing is ever erased. */
    trash(path) {
      mkdirSync(locate(['.trash']), { recursive: true })
      const place = ['.trash', Date.now() + '-' + randomUUID() + '-' + path.at(-1)]
      renameSync(locate(path), locate(place))
      return place
    },
    free() {
      const { bavail, bsize } = statfsSync(root)
      return bavail * bsize
    },
  }
}
