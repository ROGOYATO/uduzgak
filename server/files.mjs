import { createHash } from 'node:crypto'
import { freeName, kindOf, peopleFile, portableUploadName, validName } from '../shared/file-kinds.mjs'
import { readId } from '../shared/ids.mjs'
import { serverVersion } from '../shared/version.mjs'
import { editTasks, maxNote, maxTitle, parseTasks, readTitle, validDate } from '../shared/task-list.mjs'
import { createChats, messagesFile } from './chats.mjs'
import { openDisk } from './disk.mjs'
import { readBody, readJson, reject, sendJson } from './http.mjs'
import { createMeetings } from './meet.mjs'
import { createLimiter, matchesPassword, sealPassword } from './passwords.mjs'
import { allows, createPeople, everythingElse, isLevel, serializeRules } from './people.mjs'
import { isServerFile, openServed } from './served.mjs'

const MiB = 1024 * 1024
const maxFile = 20 * MiB
const maxText = MiB
const maxRaw = 200 * MiB
const minFree = 500 * MiB
const maxDepth = 12
const maxUndo = 1000

function revisionOf(data) {
  return createHash('sha256').update(data).digest('hex').slice(0, 32)
}

function parsePath(text) {
  const path = typeof text === 'string' && text ? text.split('/') : []
  return path.length && path.every(validName) ? path : reject(400, 'That is not a valid path.')
}

function insideChat(path) {
  return path.slice(1, -1).some(name => kindOf(name) === 'chat')
}

/** Rules for a new or moved item's path. */
function checkPlace(path, kind) {
  const name = path.at(-1)
  if (path.length < 2 || insideChat(path)) {reject(400, 'Choose a folder.')}
  if (path.length > maxDepth) {reject(400, 'Folders can be nested up to ' + (maxDepth - 1) + ' levels.')}
  if (name.toLowerCase() === peopleFile.toLowerCase() ? name !== peopleFile : kindOf(name) === 'people') {
    reject(400, 'The access file is always called ' + peopleFile + '.')
  }
  if (name === peopleFile && path.length < 3) {reject(400, 'Share a folder inside the root folder instead.')}
  if (kind === 'folder' && kindOf(name) !== 'file') {reject(400, 'A folder name cannot end in a file type like .list.')}
}

function checkOwner(path, user) {
  if (path[0] !== user) {reject(403, 'Only ' + path[0] + ' can change who has access.')}
}

function checkTopFolder(path) {
  if (path.length !== 2) {reject(400, 'Only folders directly in the root folder can be shared by ID.')}
}

function isObject(value) {
  return Boolean(value) && typeof value === 'object'
}

function taskFields(input, base = {}) {
  const fields = { ...base }
  if (input.title !== undefined) {
    const title = typeof input.title === 'string' ? input.title.replaceAll(/\s+/g, ' ').trim() : ''
    if (!title || title.length > maxTitle) {reject(400, 'A task needs a title of up to ' + maxTitle + ' characters.')}
    Object.assign(fields, readTitle(title))
  }
  const checks = {
    status: value => ['todo', 'doing', 'done'].includes(value),
    priority: value => value === null || value === 'high' || value === 'low',
    assignee: value => value === null || (typeof value === 'string' && /^[a-z0-9][a-z0-9._-]{2,31}$/.test(value)),
    due: value => value === null || validDate(value),
    note: value => typeof value === 'string' && value.length <= maxNote,
  }
  for (const [name, valid] of Object.entries(checks)) {
    if (input[name] === undefined) {continue}
    if (!valid(input[name])) {reject(400, 'That is not a valid task.')}
    fields[name] = name === 'note' ? input.note.replaceAll('\r\n', '\n').trimEnd() : input[name] ?? undefined
  }
  return fields
}

/**
 * Everything the owner keeps, as ordinary files in one directory.
 * Paths in requests start with the username of the owner.
 */
export function openFiles(root, { owner, id }) {
  const disk = openDisk(root, owner)
  const served = openServed(disk, owner, id)
  const people = createPeople(disk, served, owner)
  const limitPerson = createLimiter(10)
  const limitFolder = createLimiter(60)
  const chats = createChats(disk)
  const meetings = createMeetings()
  const undo = new Map()

  function tree(folder, user) {
    const owns = folder[0] === user
    const shares = owns ? people.rulesOf(folder)?.shares : undefined
    return disk.entries(folder).flatMap(({ name, kind }) => {
      const path = [...folder, name]
      const access = people.access(path, user)
      if (access === 'none') {return []}
      const { size, modified } = disk.stat(kind === 'chat' ? [...path, messagesFile] : path)
      const node = { name, kind, access, modified, limit: shares?.get(name) }
      if (path.length === 2 && served.offers(name)) {node.id = served.entryOf(name).id}
      if (kind !== 'folder') {return [{ ...node, size: kind === 'chat' ? undefined : size }]}
      const rules = owns ? people.rulesOf(path) : undefined
      const sharedWith = rules?.people ? [...rules.people].filter(([, level]) => level !== 'none').length : undefined
      return [{ ...node, sharedWith, children: tree(path, user) }]
    })
  }

  /** Every operation starts here: resolve the path, then prove the caller may use it. */
  function open(path, user, { level = 'view', kinds }) {
    const kind = disk.kind(path)
    const granted = people.access(path, user)
    if (!kind || granted === 'none' || (kinds && !kinds.includes(kind))) {
      reject(404, 'This is no longer here, or it is not shared with you.')
    }
    if (!allows(granted, level)) {reject(403, 'You can view this, but not change it.')}
    return kind
  }

  function openPlace(path, user) {
    open(path.slice(0, -1), user, { kinds: ['folder'] })
    if (people.access(path, user) !== 'edit') {reject(403, 'You cannot add anything to this folder.')}
    if (path.at(-1) === peopleFile) {checkOwner(path, user)}
  }

  // Moving or deleting a folder must not touch items its owner has hidden from this person.
  function checkBranch(path, user) {
    if (path[0] === user) {return}
    if (people.access(path, user) !== 'edit') {reject(403, 'This folder contains items you cannot change.')}
    if (disk.kind(path) !== 'folder') {return}
    for (const { name } of disk.entries(path)) {
      if (name === peopleFile) {reject(403, 'Only ' + path[0] + ' can move or delete a folder with its own People file.')}
      checkBranch([...path, name], user)
    }
  }

  function checkSpace(size) {
    if (disk.free() - size < minFree) {reject(413, 'The disk of this server is almost full. Its owner needs to make room.')}
  }

  function put(folder, name, bytes) {
    const free = freeName(name, taken => disk.exists([...folder, taken]))
    disk.create([...folder, free], bytes)
    return free
  }

  async function receive(req, folder) {
    if (req.headers['content-type'] !== 'application/octet-stream') {reject(415, 'Expected a file.')}
    let name = ''
    try {name = decodeURIComponent(req.headers['x-filename'] ?? '')} catch { /* Falls back to Untitled. */ }
    const bytes = await readBody(req, maxFile)
    checkSpace(bytes.length)
    return { name: portableUploadName(name), bytes }
  }

  function make(path, { folder, content = '' }) {
    const kind = kindOf(path.at(-1))
    if (folder) {disk.makeFolder(path)}
    else if (kind === 'chat') {chats.create(path)}
    else if (kind === 'file' || kind === 'folders') {reject(400, 'Choose what to create.')}
    else {disk.create(path, kind === 'people' ? serializeRules({}) : content)}
    if (kind === 'people') {people.invalidate()}
  }

  function readText(path) {
    if (disk.stat(path).size > maxText) {reject(413, 'This file is too large to edit here. Download it instead.')}
    const data = disk.read(path)
    return { content: data.toString(), revision: revisionOf(data) }
  }

  /** What a folder looks like to someone who knows its ID. */
  function connect(folder, user) {
    const entry = served.find(folder)
    const path = entry && [owner, entry.name]
    if (!entry || disk.kind(path) !== 'folder') {return { id: folder, state: 'missing' }}
    const access = people.access(path, user)
    if (access !== 'none') {
      return { id: folder, state: 'open', node: { id: folder, name: entry.name, kind: 'folder', access, modified: disk.stat(path).modified, children: tree(path, user) } }
    }
    const blocked = people.rulesOf(path)?.people?.get(user) === 'none'
    return { id: folder, state: entry.password && !blocked ? 'password' : 'closed' }
  }

  /** Every file of an item, with its place inside it, and the folders that have none. */
  function contents(path, inside = []) {
    const kind = disk.kind([...path, ...inside])
    if (kind !== 'folder' && kind !== 'chat') {return [{ path: inside }]}
    const entries = disk.entries([...path, ...inside])
    return entries.length ? entries.flatMap(({ name }) => contents(path, [...inside, name])) : [{ path: inside, folder: true }]
  }

  function describePeople(path, user) {
    const entry = path.length === 2 ? served.entryOf(path[1]) : undefined
    const invite = entry && served.offers(path[1]) ? { id: entry.id, password: Boolean(entry.password), gives: entry.gives ?? 'view' } : undefined
    return { ...people.describe(path, user), invite }
  }

  // Reading a body takes time, so each action checks access again right before it writes.
  const actions = {
    async create({ req, path, user }) {
      const { folder, content } = await readJson(req, 2 * maxText)
      if (isServerFile(path)) {reject(400, 'Set up a server to get this file.')}
      if (content !== undefined && (typeof content !== 'string' || content.length > maxText)) {reject(400, 'That text is too long.')}
      checkPlace(path, folder ? 'folder' : undefined)
      openPlace(path, user)
      checkSpace(content?.length ?? 0)
      make(path, { folder, content })
      return {}
    },
    async move({ req, path, user }) {
      const to = parsePath((await readJson(req)).to)
      const kind = open(path, user, { level: 'edit' })
      if (path.at(-1) === peopleFile) {reject(400, 'The People file stays with its folder.')}
      if (path.length < 2 || insideChat(path)) {reject(400, 'This cannot be moved.')}
      if (to[0] !== path[0]) {reject(400, 'Items stay on their server. Download it to keep a copy.')}
      if (isServerFile(path) && to.length !== 2) {reject(400, 'The server file stays in the root folder.')}
      checkPlace(to, kind)
      openPlace(to, user)
      if (kind !== 'folder' && kindOf(to.at(-1)) !== kind) {reject(400, 'The file type cannot change.')}
      if (to.length > path.length && path.every((name, index) => name === to[index])) {reject(400, 'A folder cannot go inside itself.')}
      checkBranch(path, user)
      disk.move(path, to)
      people.invalidate()
      if (path.length === 2 && to.length === 2) {served.renamed(path[1], to[1])}
      else if (path.length === 2) {served.withdraw(path[1])}
      people.moveShare(path, to)
      return {}
    },
    async delete({ req, path, user }) {
      await readJson(req)
      open(path, user, { level: 'edit' })
      if (path.length < 2 || insideChat(path) || isServerFile(path)) {reject(400, 'This cannot be deleted.')}
      if (path.at(-1) === peopleFile) {checkOwner(path, user)}
      checkBranch(path, user)
      const place = disk.trash(path)
      const shared = path.length === 2 || (path.length === 3 && path[2] === peopleFile) ? served.entryOf(path[1]) : undefined
      if (path.length === 2 && shared) {served.remove(path[1])}
      else if (shared) {served.withdraw(path[1])}
      people.invalidate()
      const id = place.at(-1).split('-').slice(1, 6).join('-')
      undo.set(id, { place, path, user, shared, limit: people.moveShare(path) })
      if (undo.size > maxUndo) {undo.delete(undo.keys().next().value)}
      return { undo: id }
    },
    async restore({ req, path, user }) {
      const { id } = await readJson(req)
      const entry = undo.get(id)
      if (entry?.user !== user || entry.path.join('/') !== path.join('/')) {reject(404, 'This can no longer be undone here. It is still in the server’s trash.')}
      openPlace(path, user)
      disk.move(entry.place, path)
      undo.delete(id)
      people.invalidate()
      if (entry.shared && !entry.shared.off) {served.offer(path[1], entry.shared.id, { password: entry.shared.password, gives: entry.shared.gives })}
      if (entry.limit) {people.restoreShare(path, entry.limit)}
      return {}
    },
    async text({ req, path, user }) {
      const { content, revision } = await readJson(req, 2 * maxText)
      if (typeof content !== 'string' || Buffer.byteLength(content) > maxText) {reject(413, 'A text file can hold up to 1 MB.')}
      open(path, user, { level: 'edit', kinds: ['note', 'doc'] })
      const current = readText(path)
      if (current.revision !== revision) {reject(409, 'Someone else changed this file.')}
      disk.write(path, content)
      return { revision: revisionOf(Buffer.from(content)) }
    },
    async list({ req, path, user }) {
      const { add, id, changes, remove, before } = await readJson(req)
      open(path, user, { level: 'edit', kinds: ['list'] })
      if (add ? !isObject(add) || add.title === undefined : typeof id !== 'string' ||
        !(remove === true || isObject(changes) || before === null || typeof before === 'string')) {reject(400, 'That change is not valid.')}
      const result = editTasks(disk.read(path).toString(), {
        id, remove, before,
        add: add && taskFields(add, { status: 'todo' }),
        changes: changes && taskFields(changes),
      })
      if (!result) {reject(404, 'Someone else changed or removed this task.')}
      if (result.text.length > maxText) {reject(413, 'This list is full. Start another one.')}
      disk.write(path, result.text)
      const tasks = parseTasks(result.text)
      return { tasks, id: tasks[result.index]?.id }
    },
    async chat({ req, path, user }) {
      open(path, user, { level: 'edit', kinds: ['chat'] })
      if (req.headers['content-type'] === 'application/octet-stream') {
        const { name, bytes } = await receive(req, path)
        open(path, user, { level: 'edit', kinds: ['chat'] })
        return chats.post(path, user, { filename: put(path, name, bytes), size: bytes.length })
      }
      const { message } = await readJson(req)
      if (typeof message !== 'string' || !message.trim() || message.length > 4000) {reject(400, 'A message can hold up to 4,000 characters.')}
      open(path, user, { level: 'edit', kinds: ['chat'] })
      return chats.post(path, user, { message: message.trim() })
    },
    async meet({ req, path, user }) {
      const input = await readJson(req)
      open(path, user, { level: 'edit', kinds: ['chat'] })
      return meetings.exchange(path.join('/'), input.action === 'join' ? { ...input, author: user } : input)
    },
    async file({ req, path, user }) {
      open(path, user, { level: 'edit', kinds: ['folder'] })
      const { name, bytes } = await receive(req, path)
      openPlace([...path, name], user)
      return { name: put(path, name, bytes) }
    },
    /** Gives a folder of the root an ID, or takes it back. The account service makes the IDs. */
    async share({ req, path, user }) {
      const input = await readJson(req)
      checkOwner(path, user)
      checkTopFolder(path)
      if (input.off === true) {
        if (disk.kind(path)) {served.withdraw(path[1])}
        else {served.remove(path[1])}
        return {}
      }
      open(path, user, { kinds: ['folder'] })
      const folder = input.id ?? served.entryOf(path[1])?.id
      if (!folder) {return { needsId: true }}
      if (readId(folder) !== folder) {reject(400, 'That is not a folder ID.')}
      if (input.password !== undefined && !/^[\w-]{22}\.[\w-]{86}$/.test(input.password)) {reject(400, 'That is not a password line.')}
      if (!disk.exists([...path, peopleFile])) {make([...path, peopleFile], {})}
      served.offer(path[1], folder, input.password ? { password: input.password, gives: input.gives === 'edit' ? 'edit' : 'view' } : {})
      return {}
    },
    /** The settings of a shared folder, for the server it moves to. Nobody else can open it from now on. */
    async handover({ req, path, user }) {
      await readJson(req)
      checkOwner(path, user)
      checkTopFolder(path)
      const { id: folder, password, gives, off } = served.entryOf(path[1]) ?? {}
      if (!folder || off) {return {}}
      served.withdraw(path[1])
      return { id: folder, password, gives }
    },
    /** Writes one file of an item that moves here from another server of the same owner, exactly as it was. */
    async raw({ req, path, user }) {
      if (req.headers['content-type'] !== 'application/octet-stream') {reject(415, 'Expected a file.')}
      checkOwner(path, user)
      if (path.length < 2) {reject(400, 'Choose a name.')}
      const bytes = await readBody(req, maxRaw)
      checkSpace(bytes.length)
      disk.ensureFolder(path.slice(0, -1))
      disk.create(path, bytes)
      people.invalidate()
      return {}
    },
    async password({ req, path, user }) {
      const { password, gives } = await readJson(req)
      checkOwner(path, user)
      checkTopFolder(path)
      if (!served.offers(path[1])) {reject(409, 'Share this folder first.')}
      if (password !== null && (typeof password !== 'string' || password.length < 8 || password.length > 256)) {
        reject(400, 'A folder password needs at least 8 characters.')
      }
      if (password && !['view', 'edit'].includes(gives)) {reject(400, 'Choose what the password gives.')}
      const sealed = password ? await sealPassword(password) : undefined
      served.change(path[1], { password: sealed, gives: password ? gives : undefined })
      return describePeople(path, user)
    },
    async people({ req, path, user }) {
      const input = await readJson(req)
      open(path, user, { kinds: ['folder'] })
      if (input.leave) {
        people.leave(path, user)
        return {}
      }
      checkOwner(path, user)
      if (input.access !== null && !isLevel(input.access)) {reject(400, 'Choose what they can do.')}
      if (input.person !== undefined) {
        // The app looks usernames up at the account service first. Removing takes any name typed into the file by hand.
        const { person } = input
        if (typeof person !== 'string' || (input.access !== null && !/^[a-z0-9][a-z0-9._-]{2,31}$/.test(person))) {reject(400, 'That is not a username.')}
        if (person === user) {reject(400, 'This is your folder. You always have access.')}
        // Someone who knows the password could come straight back, so they are blocked first.
        const returns = input.access === null && path.length === 2 && served.entryOf(path[1])?.password &&
          people.rulesOf(path)?.people?.get(person) !== 'none'
        people.setPerson(path, person, returns ? 'none' : input.access)
      } else {people.setShare(path, input.item ?? everythingElse, input.access)}
      return describePeople(path, user)
    },
  }

  const views = {
    text: ({ path, user }) => {
      open(path, user, { kinds: ['note', 'doc'] })
      return readText(path)
    },
    list: ({ path, user }) => {
      open(path, user, { kinds: ['list'] })
      return { tasks: parseTasks(disk.read(path).toString()) }
    },
    chat: ({ path, user, query }) => {
      open(path, user, { kinds: ['chat'] })
      const before = Number(query.get('before') ?? Number.MAX_SAFE_INTEGER)
      if (!Number.isSafeInteger(before)) {reject(400, 'That is not a message number.')}
      return { ...chats.page(path, before), meeting: meetings.count(path.join('/')) }
    },
    people: ({ path, user }) => {
      open(path, user, { kinds: ['folder'] })
      return describePeople(path, user)
    },
    contents: ({ path, user }) => {
      checkOwner(path, user)
      open(path, user, {})
      return { files: contents(path) }
    },
    raw({ res, path, user }) {
      checkOwner(path, user)
      if (disk.kind(path) === 'folder' || !disk.kind(path)) {reject(404, 'This is no longer here.')}
      res.setHeader('Content-Disposition', 'attachment')
      res.setHeader('Content-Type', 'application/octet-stream')
      res.end(disk.read(path))
    },
    server: ({ path, user }) => {
      checkOwner(path, user)
      return served.describe()
    },
    file({ res, path, user }) {
      const kind = open(path, user, {})
      if (['folder', 'chat', 'people', 'server'].includes(kind) || path.at(-1) === messagesFile) {reject(404, 'This is not a file.')}
      // Uploads are untrusted, so the browser must never run one as a page.
      res.setHeader('Content-Disposition', 'attachment')
      res.setHeader('Content-Type', 'application/octet-stream')
      res.end(disk.read(path))
    },
  }

  async function join(req, user) {
    const { folder, password } = await readJson(req, 4096)
    if (typeof password !== 'string' || password.length > 256) {reject(403, 'That is not the password.')}
    const { state } = connect(folder, user)
    if (state === 'open') {return}
    if (state !== 'password') {reject(403, 'Ask the owner to add you to this folder.')}
    limitPerson(user)
    limitFolder(folder)
    if (!await matchesPassword(password, served.find(folder).password)) {reject(403, 'That is not the password.')}
    // The owner may have closed it, or blocked this person, while the password was checked.
    if (connect(folder, user).state !== 'password') {reject(403, 'Ask the owner to add you to this folder.')}
    const { name, gives } = served.find(folder)
    people.setPerson([owner, name], user, gives ?? 'view')
  }

  return {
    disk, served,
    close() {meetings.close()},
    async handle(req, res, { name, query, user }) {
      const get = req.method === 'GET'
      if (name === 'tree' && get) {
        if (user !== owner) {reject(403, 'Only ' + owner + ' can open this.')}
        return sendJson(res, { version: serverVersion, children: tree([owner], user) })
      }
      if (name === 'connect' && get) {
        return sendJson(res, { owner, folders: (query.get('folders') ?? '').split(',').slice(0, 200).map(folder => connect(folder, user)) })
      }
      if (name === 'join' && !get) {
        await join(req, user)
        return sendJson(res, {})
      }
      const operations = get ? views : actions
      if (!Object.hasOwn(operations, name)) {reject(404, 'Unknown request.')}
      const result = await operations[name]({ req, res, query, user, path: parsePath(query.get('path')) })
      if (result) {sendJson(res, result)}
    },
  }
}
