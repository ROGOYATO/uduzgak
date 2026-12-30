import { peopleFile } from '../shared/file-kinds.mjs'
import { reject } from './http.mjs'

const levels = ['none', 'view', 'edit']
/** In "shares", this name stands for everything without a setting of its own. */
export const everythingElse = '*'
const refreshAfter = 1000

export function allows(level, needed) {
  return levels.indexOf(level) >= levels.indexOf(needed)
}

function lower(a, b) {
  return allows(a, b) ? b : a
}

function levelMap(value = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {throw new Error('Expected an object of names and access levels')}
  const map = new Map(Object.entries(value))
  for (const [name, level] of map) {
    if (!levels.includes(level)) {throw new Error('Unknown access for "' + name + '", expected none, view or edit')}
  }
  return map
}

export function parseRules(text) {
  const data = JSON.parse(text || '{}')
  return { people: levelMap(data.people), shares: levelMap(data.shares) }
}

export function serializeRules({ people = new Map(), shares = new Map() }) {
  return JSON.stringify({ people: Object.fromEntries(people), shares: Object.fromEntries(shares) }, null, 2) + '\n'
}

/**
 * Decides who may do what from the People files along a path.
 *
 * The owner of the home folder may do everything in it. Anyone else starts with nothing.
 * Each folder on the way down can set a person's access, and its "shares" cap what
 * its items inherit. A person set to "none" is out of the whole branch.
 */
export function createPeople(disk) {
  let rules = new Map()
  let scanned = -Infinity

  function load(folder) {
    const file = [...folder, peopleFile]
    try {return parseRules(disk.read(file).toString())}
    catch (error) {
      process.stderr.write('Not shared until fixed: ' + file.join('/') + ' (' + error.message + ')\n')
      return { invalid: true }
    }
  }

  function visit(folder, found) {
    for (const { name, kind } of disk.entries(folder)) {
      if (name === peopleFile && folder.length) {found.set(folder.join('/'), { folder, ...load(folder) })}
      else if (kind === 'folder') {visit([...folder, name], found)}
    }
    return found
  }

  // Everyone polls, so keep the rules in memory and notice manual edits within a second.
  function current() {
    if (performance.now() - scanned >= refreshAfter) {
      rules = visit([], new Map())
      scanned = performance.now()
    }
    return rules
  }

  function invalidate() {scanned = -Infinity}

  function rulesOf(folder) {
    return current().get(folder.join('/'))
  }

  function save(folder, next) {
    disk.write([...folder, peopleFile], serializeRules(next))
    invalidate()
  }

  function access(path, user) {
    if (path[0] === user) {return 'edit'}
    let level = 'none'
    let shares
    for (const [index, name] of path.entries()) {
      level = lower(level, shares?.get(name) ?? shares?.get(everythingElse) ?? 'edit')
      const found = rulesOf(path.slice(0, index + 1))
      if (found?.invalid) {return 'none'}
      const own = found?.people.get(user)
      if (own === 'none') {return 'none'}
      level = own ?? level
      shares = found?.shares
    }
    return level
  }

  function editable(folder) {
    const found = rulesOf(folder)
    if (found?.invalid) {reject(409, 'This People file has a mistake in it. Correct it on the server, or delete it to stop sharing.')}
    return { people: new Map(found?.people), shares: new Map(found?.shares) }
  }

  return {
    access, rulesOf, invalidate,

    describe(folder, user) {
      const found = rulesOf(folder)
      const owns = folder[0] === user
      const names = new Set()
      for (let depth = 1; depth <= folder.length; depth++) {
        for (const name of rulesOf(folder.slice(0, depth))?.people?.keys() ?? []) {names.add(name)}
      }
      names.delete(folder[0])
      const members = [...names].sort((a, b) => a.localeCompare(b))
        .map(username => ({ username, access: access(folder, username), here: found?.people?.has(username) ?? false }))
      return {
        owner: folder[0],
        invalid: found?.invalid,
        members: owns ? members : members.filter(member => member.access !== 'none'),
        everythingElse: found?.shares?.get(everythingElse) ?? 'edit',
        items: owns ? disk.entries(folder).filter(entry => entry.name !== peopleFile)
          .map(entry => ({ ...entry, access: found?.shares?.get(entry.name) ?? null })) : [],
      }
    },

    /** An access of null removes the setting, so the inherited one applies again. */
    setPerson(folder, username, level) {
      const next = editable(folder)
      if (level === null) {next.people.delete(username)} else {next.people.set(username, level)}
      save(folder, next)
    },

    setShare(folder, name, level) {
      if (name !== everythingElse && (name === peopleFile || !disk.entries(folder).some(entry => entry.name === name))) {
        reject(404, '“' + name + '” is no longer in this folder.')
      }
      const next = editable(folder)
      if (level === null) {next.shares.delete(name)} else {next.shares.set(name, level)}
      save(folder, next)
    },

    /** Only the owner can lift a block, so a blocked person cannot leave to clear it. */
    leave(folder, user) {
      const level = rulesOf(folder)?.people?.get(user)
      if (!level || level === 'none') {reject(409, 'You were added in a folder above this one. Leave that folder instead.')}
      const next = editable(folder)
      next.people.delete(user)
      save(folder, next)
    },

    /** Shared folders this person can open although they cannot open the folder above. */
    sharedWith(user) {
      return [...current().values()].flatMap(({ folder }) =>
        folder[0] !== user && access(folder, user) !== 'none' && access(folder.slice(0, -1), user) === 'none' ? [folder] : [])
    },

    /** An item keeps its own setting when it moves. */
    moveShare(from, to) {
      const level = rulesOf(from.slice(0, -1))?.shares?.get(from.at(-1))
      if (level) {
        const source = editable(from.slice(0, -1))
        source.shares.delete(from.at(-1))
        save(from.slice(0, -1), source)
      }
      if (to && level) {this.restoreShare(to, level)}
      return level
    },

    restoreShare(path, level) {
      const target = editable(path.slice(0, -1))
      target.shares.set(path.at(-1), level)
      save(path.slice(0, -1), target)
    },
  }
}

export function isLevel(value) {
  return levels.includes(value)
}
