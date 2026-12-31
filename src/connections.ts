import { readId } from '../shared/ids.mjs'
import { serverVersion } from '../shared/version.mjs'
import { ApiError, change, changeAccount, copyFile, read, readAccount, saveFile, serverOf, setServer } from './api'
import type { Node, Place, Problem } from './api'
import { arrange } from './workspace'

/** The app keeps this file, not a server. It lists the folders of others that you connected to. */
export const foldersFile = 'Connected.folders'

/** The last known name and owner say which folder it is while its server is off. */
export interface Connected { id: string; name?: string; owner?: string }

function key(me: string) {return 'uduzgak.folders.' + me}

function textOf(value: unknown) {return typeof value === 'string' ? value : undefined}

export function parseConnected(text: string): Array<Connected> {
  let data: unknown
  try {data = JSON.parse(text)} catch {throw new ApiError(400, 'That is not a list of folders.')}
  const { folders } = (data ?? {}) as { folders?: unknown }
  if (!Array.isArray(folders)) {throw new ApiError(400, 'That is not a list of folders.')}
  return folders.flatMap((entry: { id?: unknown; name?: unknown; owner?: unknown } | null) => {
    const id = readId(entry?.id)
    return id ? [{ id, name: textOf(entry?.name), owner: textOf(entry?.owner) }] : []
  })
}

function readConnected(me: string): Array<Connected> {
  const stored = localStorage.getItem(key(me))
  try {return stored ? parseConnected(stored) : []}
  catch {return []}
}

function serialize(folders: Array<Connected>) {
  return JSON.stringify({ folders }, null, 2) + '\n'
}

function writeConnected(me: string, folders: Array<Connected>) {
  localStorage.setItem(key(me), serialize(folders))
}

/** Replaces the whole list. */
export function setConnected(me: string, folders: Array<Connected>) {
  writeConnected(me, folders)
  forgetPlaces()
}

export function connect(me: string, added: Array<Connected>) {
  const folders = readConnected(me)
  const fresh = added.filter(({ id }) => !folders.some(entry => entry.id === id))
  writeConnected(me, [...folders, ...fresh])
  forgetPlaces()
  return fresh.length
}

export function disconnect(me: string, id: string) {
  writeConnected(me, readConnected(me).filter(entry => entry.id !== id))
}

export function saveConnected(me: string) {
  saveFile(foldersFile, new Blob([serialize(readConnected(me))], { type: 'application/json' }))
}

type Places = Awaited<ReturnType<typeof ask>>
let places: { asked: string; until: number; answer: Places } | undefined
function ask(query: string) {return readAccount('places', { folders: query })}

/** Asks again the next time. Folders and servers rarely move, so a refresh does not. */
export function forgetPlaces() {
  if (places) {places.until = 0}
}

async function findPlaces(me: string, ids: Array<string>) {
  const query = ids.join(',')
  const asked = me + ' ' + query
  if (places?.asked === asked && places.until > Date.now()) {return places.answer}
  try {
    const answer = await ask(query)
    places = { asked, until: Date.now() + 30_000, answer }
    return answer
  } catch (error) {
    // The servers work without the account service, for as long as the passes last.
    if (places?.asked === asked && error instanceof ApiError && (!error.status || error.status >= 500)) {return places.answer}
    throw error
  }
}

/** A server that did not answer gets a pause, so the others stay fast. */
const resting = new Map<string, number>()
export function wake(server: string) {
  resting.delete(server)
  forgetPlaces()
}

async function answerFrom<Answer>(server: string, load: () => Promise<Answer>): Promise<Answer | undefined> {
  if ((resting.get(server) ?? 0) > Date.now()) {return undefined}
  try {
    const answer = await load()
    resting.delete(server)
    return answer
  } catch (error) {
    if (!(error instanceof ApiError)) {throw error}
    // Whatever is wrong with one server, the rest of the root folder still opens.
    resting.set(server, Date.now() + 10_000)
    forgetPlaces()
    return undefined
  }
}

const patience = 6000

/** What servers and folders held when they last answered. An open note with unsaved text must survive a server that drops out. */
const latest = new Map<string, Array<Node>>()

async function loadServer({ id }: Place, me: string): Promise<Array<Node>> {
  const names = 'uduzgak.server.' + id
  const answer = await answerFrom(id, () => read('tree', id, '', patience))
  if (!answer) {
    const name = localStorage.getItem(names) ?? id + '.server'
    const items = latest.get(me + ' ' + id)?.filter(node => node.kind !== 'server') ?? []
    return [...items, { name, path: id + '/' + name, kind: 'server', access: 'view', modified: 0, problem: 'offline' }]
  }
  const file = answer.children.find(node => node.kind === 'server')
  if (file) {localStorage.setItem(names, file.name)}
  if (file && answer.version < serverVersion) {file.problem = 'outdated'}
  const nodes = arrange(answer.children, id)
  latest.set(me + ' ' + id, nodes)
  return nodes
}

async function loadConnected(server: string, folders: Array<Connected>, me: string): Promise<Array<Node>> {
  const answer = await answerFrom(server, () => read('connect', server, 'folders=' + folders.map(({ id }) => id).join(','), patience))
  const owner = answer?.owner ?? folders.find(entry => entry.owner)?.owner
  return folders.map(entry => {
    const found = answer?.folders.find(({ id }) => id === entry.id)
    // It may have moved to another server.
    if (found?.state === 'missing') {forgetPlaces()}
    if (found?.node && owner) {
      entry.name = found.node.name
      entry.owner = owner
      const nodes = arrange([found.node], server)
      latest.set(me + ' ' + entry.id, nodes)
      return nodes[0]
    }
    const before = found ? undefined : latest.get(me + ' ' + entry.id)
    if (before) {return { ...before[0], problem: 'offline' as const }}
    return closedNode(entry, server, found ? found.state === 'open' ? 'missing' : found.state : 'offline')
  })
}

function closedNode({ id, name = id }: Connected, server: string, problem: Problem): Node {
  return { id, name, path: server + '/' + name, kind: 'folder', access: 'view', modified: 0, problem }
}

/** Which folder was at a path, so a page can follow it when it is renamed or moves to another server. */
const seen = new Map<string, string>()

/** The folder that keeps you from something inside it. */
export function findClosed(root: Node, path: string) {
  return root.children?.find(child => child.problem && path.startsWith(child.path + '/'))
}

/** Finds the present path of something inside a folder that has an ID. */
export function findMoved(root: Node, path: string) {
  const [server, name, ...rest] = path.split('/')
  // A folder that was just connected is known by its ID until its server has told the name.
  const id = seen.get(server + '/' + name) ?? name
  const folder = root.children?.find(child => child.id !== undefined && child.id === id)
  if (!folder || folder.path === server + '/' + name) {return undefined}
  return folder.problem ? folder.path : [folder.path, ...rest].join('/')
}

export interface Root { node: Node; home: string; servers: Array<Place> }

/** Your root folder: what is on your servers, and the folders of others you connected to. */
export async function loadRoot(me: string): Promise<Root> {
  const connected = readConnected(me)
  const { servers, folders } = await findPlaces(me, connected.map(({ id }) => id))
  for (const { id, address } of servers) {setServer(id, address, me)}
  const own = new Set(servers.map(({ id }) => id))
  const byServer = new Map<string, Array<Connected>>()
  const lost: Array<Node> = []
  for (const entry of connected) {
    const place = folders.find(({ id }) => id === entry.id)
    if (!place) {
      lost.push(closedNode(entry, entry.id, 'missing'))
      continue
    }
    // Your own folder is in the root folder already.
    if (own.has(place.server)) {continue}
    if (!byServer.has(place.server)) {setServer(place.server, place.address, entry.owner ?? '')}
    byServer.set(place.server, [...byServer.get(place.server) ?? [], entry])
  }
  const [ownChildren, others] = await Promise.all([
    Promise.all(servers.map(server => loadServer(server, me))),
    Promise.all([...byServer].map(async ([server, entries]) => {
      const nodes = await loadConnected(server, entries, me)
      const owner = entries.find(entry => entry.owner)?.owner
      const place = folders.find(folder => folder.server === server)
      if (owner && place) {setServer(server, place.address, owner)}
      return nodes
    })),
  ])
  rememberNames(me, connected)
  const file: Array<Node> = connected.length ? [{ name: foldersFile, path: foldersFile, kind: 'folders', access: 'view', modified: 0 }] : []
  const children = arrange([...ownChildren.flat(), ...others.flat(), ...lost, ...file], '')
  for (const { id, path } of children) {if (id && !path.endsWith('/' + id)) {seen.set(path, id)}}
  return { node: { name: '/', path: '', kind: 'folder', access: 'edit', modified: 0, children }, home: servers[0]?.id ?? '', servers }
}

/** Someone may have connected or disconnected a folder while the servers answered. */
function rememberNames(me: string, seen: Array<Connected>) {
  const now = readConnected(me)
  const next = now.map(entry => seen.find(({ id }) => id === entry.id) ?? entry)
  if (serialize(next) !== serialize(now)) {writeConnected(me, next)}
}

/** Connects by an ID or link, and returns where the folder is. */
export async function connectTo(me: string, text: string) {
  const id = readId(text)
  if (!id) {throw new ApiError(400, 'A folder ID looks like R4T8-K2M9. Ask the person who shares it.')}
  const { servers, folders: [place] } = await readAccount('places', { folders: id })
  if (!place) {throw new ApiError(404, 'No folder has the ID ' + id + '. Ask the person who shares it.')}
  if (!servers.some(server => server.id === place.server)) {connect(me, [{ id }])}
  resting.delete(place.server)
  return { id, server: place.server }
}

/** Lets people into a folder of your root. A folder gets its ID the first time. */
export async function share(path: string) {
  const { needsId } = await change('share', path, {})
  if (!needsId) {return}
  const { id } = await changeAccount('folder-add', { server: serverOf(path) })
  await change('share', path, { id })
}

/**
 * Moves an item of your root folder to another of your servers. A shared folder keeps its ID, people and password.
 * The original stays in the trash of the old server.
 */
export async function moveToServer(node: Node, server: string) {
  const to = server + '/' + node.name
  const taken = (await read('tree', server)).children.some(child => child.name.toLowerCase() === node.name.toLowerCase())
  if (taken) {throw new ApiError(409, 'That server already has “' + node.name + '”. Rename one of them first.')}
  // From here on nobody else can change it, so nothing gets lost between copying and deleting.
  const settings = node.kind === 'folder' ? await change('handover', node.path, {}) : {}
  let copied = false
  try {
    const { files } = await read('contents', node.path)
    for (const { path, folder } of files) {
      const inside = path.map(name => '/' + name).join('')
      if (folder) {await makeFolders(to, path)}
      else {await copyFile(node.path + inside, to + inside)}
      copied = true
    }
    if (settings.id) {
      await change('share', to, settings)
      await changeAccount('folder-move', { id: settings.id, server })
    }
  } catch (error) {
    if (settings.id) {await change('share', node.path, settings)}
    if (copied) {await change('delete', to, {})}
    throw error
  }
  await change('delete', node.path, {})
  forgetPlaces()
  return to
}

async function makeFolders(top: string, names: Array<string>) {
  for (let depth = 0; depth <= names.length; depth++) {
    try {await change('create', [top, ...names.slice(0, depth)].join('/'), { folder: true })}
    catch (error) {if (!(error instanceof ApiError) || error.status !== 409) {throw error}}
  }
}
