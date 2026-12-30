import type { FileKind } from '../shared/file-kinds.mjs'
import type { Task, TaskEdit } from '../shared/task-list.mjs'

export type Access = 'none' | 'view' | 'edit'

export interface Node {
  name: string
  /** Starts with the username of the home folder the item is in. */
  path: string
  kind: FileKind | 'folder'
  access: Access
  modified: number
  size?: number
  children?: Array<Node>
  /** What the People file next to this item sets for it. Only its owner sees this. */
  limit?: Access
  /** How many people the folder's own People file lets in. Only its owner sees this. */
  sharedWith?: number
}

export interface Account { username: string | null; needsKey: boolean; demo: boolean }

export interface Member { username: string; access: Access; here: boolean }

export interface People {
  owner: string
  invalid?: boolean
  members: Array<Member>
  everythingElse: Access
  items: Array<{ name: string; kind: Node['kind']; access: Access | null }>
}

export interface Message { id: number; author: string; created: number; message?: string; filename?: string; size?: number }

export interface Attendee { id: number; author: string; audio: boolean; video: boolean; sdp?: string }

/** What the server answers, by operation. */
interface Answers {
  tree: { children: Array<Node>; shared: Array<Node> }
  text: { content: string; revision: string }
  list: { tasks: Array<Task>; id?: string }
  chat: { messages: Array<Message>; more: boolean; meeting: number }
  people: People
  account: Account
}

interface Changes {
  create: { body: { folder?: boolean; content?: string }; answer: object }
  move: { body: { to: string }; answer: object }
  delete: { body: object; answer: { undo: string } }
  restore: { body: { id: string }; answer: object }
  text: { body: { content: string; revision: string }; answer: { revision: string } }
  list: { body: TaskEdit; answer: Answers['list'] }
  chat: { body: { message: string }; answer: Message }
  people: { body: { leave: true } | { access: Access | null; person?: string; item?: string }; answer: People }
  'account/login': { body: { username: string; password: string }; answer: Account }
  'account/register': { body: { username: string; password: string; key?: string }; answer: Account }
  'account/logout': { body: object; answer: Account }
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

/** Requests name the account this tab shows, so another tab cannot switch it unnoticed. */
export function setAccount(username: string, signedOut: () => void) {
  account = username
  onSignedOut = signedOut
}

interface Payload { body: string | File; type?: string; name?: string; keepalive?: boolean }

async function send(operation: string, path?: string, payload?: Payload): Promise<Response> {
  const [name, query = ''] = operation.split('?')
  const search = new URLSearchParams(query)
  if (path !== undefined) {search.set('path', path)}
  let response: Response
  try {
    response = await fetch('/api/' + name + '?' + search, {
      method: payload ? 'POST' : 'GET', body: payload?.body, keepalive: payload?.keepalive,
      headers: {
        'X-Uduzgak': '1', 'X-Account': account, 'Content-Type': payload?.type ?? 'application/json',
        ...payload?.name && { 'X-Filename': encodeURIComponent(payload.name) },
      },
    })
  } catch {throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.')}
  if (response.ok) {return response}
  const { error } = await answerOf<{ error?: string }>(response).catch(() => ({ error: undefined }))
  if (response.status === 401 && !name.startsWith('account/')) {onSignedOut()}
  throw new ApiError(response.status, error ?? 'Something went wrong. Try again.')
}

export async function read<Name extends keyof Answers>(operation: Name, path?: string, query = ''): Promise<Answers[Name]> {
  return answerOf(await send(operation + '?' + query, path))
}

export async function change<Name extends keyof Changes>(operation: Name, path: string | undefined, body: Changes[Name]['body']): Promise<Changes[Name]['answer']> {
  const text = JSON.stringify(body)
  // Lets the last edit finish while the tab closes. Browsers allow this for up to 64 KB.
  return answerOf(await send(operation, path, { body: text, keepalive: operation === 'text' && text.length < 20_000 }))
}

/** Adds a file to a folder, or attaches it to a chat. */
export async function upload(operation: 'file' | 'chat', path: string, file: File) {
  await send(operation, path, { body: file, type: 'application/octet-stream', name: file.name })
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
  const link = document.createElement('a')
  link.href = URL.createObjectURL(await readFile(path))
  link.download = path.split('/').at(-1) ?? ''
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30_000)
}
