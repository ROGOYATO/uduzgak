export interface Session { owner?: string; parent?: string; demo?: boolean; author: string; token?: string; id: string; name: string }
export function shortcutId(author: string, id: string) {
  return author + ':' + id
}

export interface Post {
  id: number
  author: string
  created: number
  message: string | null
  channel?: string
  filename: string | null
  size: number
}

export async function request({ token, id, author }: { token?: string; id?: string; author?: string }, path: string, body?: string | File, headers?: Record<string, string>) {
  const auth = new Headers(headers)
  if (token) {auth.set('Authorization', 'Bearer ' + token)}
  else {
    auth.set('X-Uduzgak', '1')
    auth.set('X-Account', author ?? '')
  }
  if (id) {auth.set('X-Team', id)}
  const response = await fetch('/team/' + path, {
    method: body === undefined ? 'GET' : 'POST', body, redirect: 'error',
    headers: auth, signal: path.endsWith('/meet') ? AbortSignal.timeout(10_000) : undefined,
  })
  if (path === 'access' && body !== undefined) {
    if (response.status === 403) {throw new Error('You do not have permission to make that change.')}
    if (response.status === 404) {throw new Error('Account not found. Enter an existing username.')}
    if (response.status === 409) {throw new Error('This person already has access or is blocked.')}
  }
  if (!token && (response.status === 401 || response.status === 403)) {
    window.dispatchEvent(new Event('team-access-changed'))
    throw new Error('Team access changed. Sign in again.')
  }
  if (response.status === 401) {throw new Error('Check the team key. The server may have restarted.')}
  if (response.status === 409 && (path === 'rename' || path === 'items')) {throw new Error('Choose a different name for this file type.')}
  if (response.status === 409 && path.startsWith('pages/')) {throw new Error('Someone saved a newer version. Copy your edits before reloading.')}
  if (response.status === 409) {throw new Error('This meeting is full. Try again later.')}
  if (response.status === 410) {throw new Error('Your meeting connection expired. Leave and rejoin.')}
  if (response.status === 413) {throw new Error('The file or team storage limit was reached.')}
  if (response.status === 429) {throw new Error('Another upload is in progress. Try again shortly.')}
  if (!response.ok || response.headers.get('Content-Type')?.startsWith('text/html')) {
    throw new Error('Could not reach the team service. Check the server and retry.')
  }
  return response
}

export function parsePost(data: unknown): Post {
  if (!data || typeof data !== 'object' || !('id' in data) || !Number.isSafeInteger(data.id) ||
    !('author' in data) || typeof data.author !== 'string' || !('created' in data) || typeof data.created !== 'number') {
    throw new Error('Invalid message.')
  }
  return {
    id: Number(data.id), author: data.author, created: data.created,
    message: 'message' in data && typeof data.message === 'string' ? data.message : null,
    channel: 'channel' in data && typeof data.channel === 'string' ? data.channel : undefined,
    filename: 'filename' in data && typeof data.filename === 'string' ? data.filename : null,
    size: 'size' in data && typeof data.size === 'number' ? data.size : 0,
  }
}

export async function readPosts(response: Response) {
  const data: unknown = await response.json()
  if (!Array.isArray(data)) {throw new Error('Invalid messages.')}
  return data.map(parsePost)
}

export function explain(error: unknown) {
  return error instanceof Error ? error.message : 'Could not connect. Try again.'
}

export function upload(session: Session, path: string, file: File) {
  if (file.size > 20 * 1024 * 1024) {throw new Error('Choose a file up to 20 MB.')}
  return request(session, path, file, {
    'Content-Type': 'application/octet-stream',
    'X-Filename': encodeURIComponent(file.name),
    'X-Author': encodeURIComponent(session.author),
  })
}
