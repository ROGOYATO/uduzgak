import { randomUUID } from 'node:crypto'
import { appendFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { kindOf } from '../shared/file-kinds.mjs'
import { reject } from './http.mjs'

// Home folders sit at the top, and a username may end in ".chat".
function kindOfEntry(entry, path) {
  const kind = kindOf(entry.name)
  return entry.isDirectory() && (kind !== 'chat' || !path.length) ? 'folder' : kind
}

function taken(path) {
  return reject(409, '“' + path.at(-1) + '” already exists here.')
}

/** Plain files below one directory, addressed by lists of names. */
export function openDisk(root) {
  mkdirSync(root, { recursive: true, mode: 0o700 })
  const locate = path => join(root, ...path)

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
      let kind = 'folder'
      for (const [index, name] of path.entries()) {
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
    /** Moves the item to .trash and returns its place there. Nothing is ever erased. */
    trash(path) {
      mkdirSync(locate(['.trash']), { recursive: true })
      const place = ['.trash', Date.now() + '-' + randomUUID() + '-' + path.at(-1)]
      renameSync(locate(path), locate(place))
      return place
    },
    usage(path) {
      let total = 0
      const pending = [locate(path)]
      while (pending.length) {
        const directory = pending.pop()
        for (const entry of readdirSync(directory, { withFileTypes: true })) {
          const target = join(directory, entry.name)
          if (entry.isDirectory()) {pending.push(target)}
          else if (entry.isFile()) {total += lstatSync(target).size}
        }
      }
      return total
    },
  }
}
