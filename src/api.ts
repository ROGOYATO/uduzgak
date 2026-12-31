import type { FileKind } from '../shared/file-kinds.mjs'
import type { Task, TaskEdit } from '../shared/task-list.mjs'

export type Access = 'none' | 'view' | 'edit'

export interface Node {
  name: string
  /** Starts with the ID of the server the item is on, then follows the folders. The root folder is empty. */
  path: string
  kind: FileKind | 'folder'
  /** The ID of a folder that is shared through a server. */
  id?: string
  /** Why a connected folder, or one of your servers, cannot be opened right now. */
  problem?: Problem
  access: Access
  modified: number
  size?: number
  children?: Array<Node>
  /** What the People file next to this item sets for it. Only its owner sees this. */
  limit?: Access
  /** How many people the folder's own People file lets in. Only its owner sees this. */
  sharedWith?: number
}

export type Problem = 'offline' | 'missing' | 'closed' | 'password' | 'outdated'

/** "embed" is true on the computer that runs the app, which can keep files without a separate server. */
export interface Account {
  username: string | null
  /** The folders a demo user starts with. */
  folders?: Array<{ id: string }>
  embed: boolean
  demo: boolean
}

export interface Invite { id: string; password: boolean; gives: Access }

export interface Served { name: string; id?: string; offered: boolean; password: boolean; missing?: boolean }

export interface Member { username: string; access: Access; here: boolean }

export interface People {
  owner: string
  invalid?: boolean
  /** Only a folder directly in the root folder has one, while it is shared. */
  invite?: Invite
  members: Array<Member>
  everythingElse: Access
  items: Array<{ name: string; kind: Node['kind']; access: Access | null }>
}

export interface Message { id: number; author: string; created: number; message?: string; filename?: string; size?: number }

export interface Attendee { id: number; author: string; audio: boolean; video: boolean; sdp?: string }

interface Connection { id: string; state: 'open' | 'missing' | 'closed' | 'password'; node?: Node }

/** What a server answers, by operation. */
interface Answers {
  tree: { version: number; children: Array<Node> }
  connect: { owner: string; folders: Array<Connection> }
  server: { invalid?: boolean; folders: Array<Served> }
  contents: { files: Array<{ path: Array<string>; folder?: boolean }> }
  text: { content: string; revision: string }
  list: { tasks: Array<Task>; id?: string }
  chat: { messages: Array<Message>; more: boolean; meeting: number }
  people: People
}

export interface Settings { id?: string; password?: string; gives?: Access }

interface Changes {
  create: { body: { folder?: boolean; content?: string }; answer: object }
  move: { body: { to: string }; answer: object }
  delete: { body: object; answer: { undo: string } }
  restore: { body: { id: string }; answer: object }
  text: { body: { content: string; revision: string }; answer: { revision: string } }
  list: { body: TaskEdit; answer: Answers['list'] }
  chat: { body: { message: string }; answer: Message }
  people: { body: { leave: true } | { access: Access | null; person?: string; item?: string }; answer: People }
  share: { body: Settings | { off: true }; answer: { needsId?: true } }
  handover: { body: object; answer: Settings }
  password: { body: { password: string | null; gives?: Access }; answer: People }
  join: { body: { folder: string; password: string }; answer: object }
  claim: { body: { code: string; name: string }; answer: object }
}

export interface Place { id: string; address: string }

/** What the account service answers. */
interface AccountAnswers {
  account: Account
  places: { servers: Array<Place>; folders: Array<{ id: string; server: string; address: string }> }
  pass: { pass: string }
  user: { username: string }
  reachable: { reachable: boolean }
}

interface AccountChanges {
  'account/login': { body: { username: string; password: string }; answer: Account }
  'account/register': { body: { username: string; password: string }; answer: Account }
  'account/logout': { body: object; answer: Account }
  'server-add': { body: { address: string } | { local: true; name: string }; answer: { id: string } }
  'server-address': { body: Place; answer: object }
  'server-remove': { body: { id: string }; answer: object }
  'folder-add': { body: { server: string }; answer: { id: string } }
  'folder-move': { body: { id: string; server: string }; answer: object }
}

/** The only answers come from server/ in this repository, so their shape is not checked again here. */
function answerOf<Answer>(response: Response): Promise<Answer> {
  return response.json()
}

export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

let account = ''
let onSignedOut = () => {}
/** Where servers are and whose they are, as far as this page has heard. */
const servers = new Map<string, { address: string; owner: string }>()
const passes = new Map<string, { answer: Promise<string>; until: number }>()

/** Requests name the account this tab shows, so another tab cannot switch it unnoticed. */
export function setAccount(username: string, signedOut: () => void) {
  account = username
  onSignedOut = signedOut
  servers.clear()
  passes.clear()
}

export function setServer(id: string, address: string, owner: string) {
  servers.set(id, { address, owner })
}

export function serverOf(path: string) {
  return path.split('/')[0]
}

/** Whose root folder an item is in. */
export function ownerOf(path: string) {
  return servers.get(serverOf(path))?.owner ?? account
}

interface Payload { body: BodyInit; type?: string; name?: string; keepalive?: boolean }

async function request(url: URL, headers: Record<string, string>, payload?: Payload, patience?: number): Promise<Response> {
  let response: Response
  try {
    response = await fetch(url, {
      method: payload ? 'POST' : 'GET', body: payload?.body, keepalive: payload?.keepalive,
      signal: patience ? AbortSignal.timeout(patience) : undefined,
      headers: {
        ...headers, ...payload && { 'Content-Type': payload.type ?? 'application/json' },
        ...payload?.name && { 'X-Filename': encodeURIComponent(payload.name) },
      },
    })
  } catch {throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.')}
  if (response.ok) {return response}
  const { error } = await answerOf<{ error?: string }>(response).catch(() => ({ error: undefined }))
  throw new ApiError(response.status, error ?? 'Something went wrong. Try again.')
}

async function askAccounts(operation: string, body?: AccountChanges[keyof AccountChanges]['body']) {
  try {
    return await request(new URL('/api/' + operation, location.href), { 'X-Uduzgak': '1', 'X-Account': account }, body && { body: JSON.stringify(body) })
  } catch (error) {
    if (error instanceof ApiError && error.status === 401 && !operation.startsWith('account')) {onSignedOut()}
    throw error
  }
}

export async function readAccount<Name extends keyof AccountAnswers>(operation: Name, query: Record<string, string> = {}): Promise<AccountAnswers[Name]> {
  return answerOf(await askAccounts(operation + '?' + new URLSearchParams(query)))
}

export async function changeAccount<Name extends keyof AccountChanges>(operation: Name, body: AccountChanges[Name]['body']): Promise<AccountChanges[Name]['answer']> {
  return answerOf(await askAccounts(operation, body))
}

/** Proves to one server who you are. It cannot use the pass anywhere else. */
function passFor(server: string) {
  const known = passes.get(server)
  if (known && known.until > Date.now()) {return known.answer}
  const answer = readAccount('pass', { server }).then(({ pass }) => pass)
  // The server accepts it for twice as long, so a request never leaves with one about to expire.
  passes.set(server, { answer, until: Date.now() + 5 * 60_000 })
  answer.catch(() => passes.delete(server))
  return answer
}

/** A server knows its folders as "<owner>/…". */
function toServer(path: string) {
  return [ownerOf(path), ...path.split('/').slice(1)].join('/')
}

async function send(operation: string, path: string, payload?: Payload, patience?: number): Promise<Response> {
  const [name, query = ''] = operation.split('?')
  const server = serverOf(path)
  const known = servers.get(server)
  if (!known) {throw new ApiError(404, 'This is no longer here, or it is not shared with you.')}
  const url = new URL(known.address + '/api/' + name, location.href)
  url.search = query
  url.searchParams.set('path', toServer(path))
  const attempt = async () => request(url, { Authorization: 'Bearer ' + await passFor(server) }, payload, patience)
  try {return await attempt()}
  catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) {throw error}
    passes.delete(server)
    return attempt()
  }
}

export async function read<Name extends keyof Answers>(operation: Name, path: string, query = '', patience?: number): Promise<Answers[Name]> {
  return answerOf(await send(operation + '?' + query, path, undefined, patience))
}

export async function change<Name extends keyof Changes>(operation: Name, path: string, body: Changes[Name]['body']): Promise<Changes[Name]['answer']> {
  const text = JSON.stringify('to' in body ? { to: toServer(body.to) } : body)
  // Lets the last edit finish while the tab closes. Browsers allow this for up to 64 KB.
  return answerOf(await send(operation, path, { body: text, keepalive: operation === 'text' && text.length < 20_000 }))
}

/** Adds a file to a folder, or attaches it to a chat. */
export async function upload(operation: 'file' | 'chat', path: string, file: File) {
  await send(operation, path, { body: file, type: 'application/octet-stream', name: file.name })
}

/** Copies one file from one of your servers to another, exactly as it is. */
export async function copyFile(from: string, to: string) {
  const response = await send('raw', from)
  await send('raw', to, { body: await response.blob(), type: 'application/octet-stream' })
}

type MeetRequest = { action: 'join' } | { action: 'leave'; id: number; ticket: string } | {
  action: 'sync'
  id: number
  ticket: string
  signals: Array<{ to: number; sdp: string }>
  seen: Array<number>
  audio: boolean
  video: boolean
}

export async function meet<Answer>(path: string, body: MeetRequest): Promise<Answer> {
  return answerOf(await send('meet', path, { body: JSON.stringify(body) }))
}

export async function readFile(path: string, type = 'application/octet-stream'): Promise<Blob> {
  const response = await send('file', path)
  return new Blob([await response.arrayBuffer()], { type })
}

export async function download(path: string) {
  saveFile(path.split('/').at(-1) ?? '', await readFile(path))
}

/** Hands a file to the browser, which puts it with the other downloads. */
export function saveFile(name: string, contents: Blob) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(contents)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30_000)
}
