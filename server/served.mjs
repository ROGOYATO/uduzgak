import { kindOf, splitName } from '../shared/file-kinds.mjs'
import { reject } from './http.mjs'

const refreshAfter = 1000

/**
 * The .server file in the owner's root folder: which folders this server offers, by ID.
 * An entry stays when a folder is not offered, so its ID still works when it is offered again.
 */
export function openServed(disk, owner, id) {
  let state
  let scanned = -Infinity

  function fileName() {
    return disk.entries([owner]).find(entry => entry.kind === 'server')?.name
  }

  function load(name) {
    try {
      const { folders } = JSON.parse(disk.read([owner, name]).toString())
      if (!Array.isArray(folders) || !folders.every(entry => typeof entry?.id === 'string' && typeof entry.name === 'string')) {
        throw new Error('Expected a list of folders, each with an id and a name')
      }
      return { name, folders }
    } catch (error) {
      process.stderr.write('Nothing is served until fixed: ' + name + ' (' + error.message + ')\n')
      return { name, folders: [], invalid: true }
    }
  }

  function current() {
    if (!state || performance.now() - scanned >= refreshAfter) {
      const name = fileName()
      state = name ? load(name) : { folders: [] }
      scanned = performance.now()
    }
    return state
  }

  function save(folders) {
    if (current().invalid) {reject(409, 'The .server file has a mistake in it. Correct it on the server first.')}
    // It may have been renamed a moment ago.
    disk.write([owner, fileName() ?? 'My files.server'], JSON.stringify({ id, folders }, null, 2) + '\n')
    scanned = -Infinity
  }

  function entryOf(name) {
    return current().folders.find(entry => entry.name === name)
  }

  function change(name, changes) {
    save(current().folders.map(entry => entry.name === name ? { ...entry, ...changes } : entry))
  }

  return {
    entryOf, change,
    create(name) {
      if (!fileName()) {
        disk.create([owner, name + '.server'], JSON.stringify({ id, folders: [] }, null, 2) + '\n')
        scanned = -Infinity
      }
    },
    /** A folder that is offered right now. Everything else is closed to everyone but the owner. */
    offers(name) {
      const entry = entryOf(name)
      return Boolean(entry) && entry.off !== true
    },
    find(folder) {
      return current().folders.find(entry => entry.id === folder && entry.off !== true)
    },
    /** "settings" holds the password line and access of a folder that comes from another server. */
    offer(name, folder, settings = {}) {
      const other = current().folders.find(entry => entry.id === folder && entry.name !== name)
      // Someone renamed the folder on the disk, and now says which one it is.
      if (other && disk.kind([owner, other.name]) !== 'folder') {
        this.renamed(other.name, name)
        change(name, { off: undefined })
      } else if (other) {reject(409, 'Another folder has this ID.')}
      else if (entryOf(name)) {change(name, { ...settings, id: folder, off: undefined })}
      else {save([...current().folders, { id: folder, name, ...settings }])}
    },
    /** Without its password, so a folder that takes this name later cannot be joined by surprise. */
    withdraw(name) {
      if (entryOf(name)) {change(name, { off: true, password: undefined, gives: undefined })}
    },
    remove(name) {save(current().folders.filter(entry => entry.name !== name))},
    renamed(from, to) {
      if (!entryOf(from)) {return}
      save(current().folders.filter(entry => entry.name !== to).map(entry => entry.name === from ? { ...entry, name: to } : entry))
    },
    describe() {
      const { name, folders, invalid } = current()
      const present = disk.entries([owner]).filter(entry => entry.kind === 'folder').map(entry => entry.name)
      const missing = folders.filter(entry => !present.includes(entry.name))
      return {
        id, invalid, name: name && splitName(name).stem,
        folders: [...present.map(folder => ({ name: folder, id: entryOf(folder)?.id, offered: this.offers(folder), password: Boolean(entryOf(folder)?.password) })),
          ...missing.map(entry => ({ name: entry.name, id: entry.id, offered: false, password: false, missing: true }))],
      }
    },
  }
}

export function isServerFile(path) {
  return kindOf(path.at(-1)) === 'server'
}
