import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Person } from './domain/person'
import { WorkspaceIcon } from './WorkspaceIcon'
import { useFragment } from './WorkspaceSectionNavigation'
import { download, fileSize, listFiles, readFile } from './file-store'
import type { LocalFile } from './file-store'

interface Session { author: string; token: string }
interface Post {
  id: number
  author: string
  created: number
  message: string | null
  filename: string | null
  size: number
  meeting: string | null
}

async function request(token: string, path: string, body?: string | File, headers?: Record<string, string>) {
  const response = await fetch('/team/' + path, {
    method: body === undefined ? 'GET' : 'POST', body, redirect: 'error',
    headers: { Authorization: 'Bearer ' + token, ...headers },
  })
  if (response.status === 401) {throw new Error('Check the team key. The server may have restarted.')}
  if (response.status === 413) {throw new Error('The file or team storage limit was reached.')}
  if (response.status === 429) {throw new Error('Another upload is in progress. Try again shortly.')}
  if (!response.ok || response.headers.get('Content-Type')?.startsWith('text/html')) {
    throw new Error('Could not reach the team service. Check the server and retry.')
  }
  return response
}

async function readChannels(response: Response) {
  const data: unknown = await response.json()
  if (!Array.isArray(data) || !data.every(item => typeof item === 'string')) {throw new Error('Invalid channel list.')}
  return data
}

function parsePost(data: unknown): Post {
  if (!data || typeof data !== 'object' || !('id' in data) || !Number.isSafeInteger(data.id) ||
    !('author' in data) || typeof data.author !== 'string' || !('created' in data) || typeof data.created !== 'number') {
    throw new Error('Invalid message.')
  }
  return {
    id: Number(data.id), author: data.author, created: data.created,
    message: 'message' in data && typeof data.message === 'string' ? data.message : null,
    filename: 'filename' in data && typeof data.filename === 'string' ? data.filename : null,
    meeting: 'meeting' in data && typeof data.meeting === 'string' && /^uduzgak-[a-f0-9-]{36}$/.test(data.meeting) ? data.meeting : null,
    size: 'size' in data && typeof data.size === 'number' ? data.size : 0,
  }
}

async function readPosts(response: Response) {
  const data: unknown = await response.json()
  if (!Array.isArray(data)) {throw new Error('Invalid messages.')}
  return data.map(parsePost)
}

function explain(error: unknown) {
  return error instanceof Error ? error.message : 'Could not connect. Try again.'
}

function Conversation({ session, channel, active, children }: { session: Session; channel: string; active: boolean; children: React.ReactNode }) {
  const [posts, setPosts] = useState<Array<Post>>([])
  const [draft, write] = useState('')
  const [error, setError] = useState('')
  const [offline, setOffline] = useState(false)
  const [busy, setBusy] = useState(false)
  const [older, setOlder] = useState(false)
  const [files, setFiles] = useState<Array<LocalFile>>()
  const fileInput = useRef<HTMLInputElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const path = 'channels/' + encodeURIComponent(channel)
  const { token, author } = session

  function merge(batch: Array<Post>) {
    setPosts(previous => {
      const seen = new Set(previous.map(post => post.id))
      const fresh = batch.filter(post => !seen.has(post.id))
      return fresh.length ? [...previous, ...fresh].sort((a, b) => a.id - b.id) : previous
    })
  }

  useEffect(() => {
    if (!active) {return}
    let live = true
    let timer: number
    let first = true
    async function poll() {
      try {
        const batch = await readPosts(await request(token, path))
        if (!live) {return}
        if (first) {setOlder(batch.length === 60); first = false}
        merge(batch)
        setOffline(false)
      } catch {if (live) {setOffline(true)}}
      if (live) {timer = window.setTimeout(poll, 2500)}
    }
    void poll()
    return () => {live = false; window.clearTimeout(timer)}
  }, [active, path, token])

  useLayoutEffect(() => {
    if (log.current && follow.current) {log.current.scrollTop = log.current.scrollHeight}
  }, [posts, active])

  async function run(action: () => Promise<void>) {
    setError('')
    setBusy(true)
    try {await action()} catch (error_) {setError(explain(error_))} finally {setBusy(false)}
  }

  function send(kind: 'text' | 'meet' | File) {
    if (busy || (kind === 'text' && !draft.trim())) {return}
    void run(async () => {
      if (typeof kind !== 'string' && kind.size > 20 * 1024 * 1024) {throw new Error('Choose a file up to 20 MB.')}
      const response = typeof kind !== 'string'
        ? await request(token, path, kind, {
          'Content-Type': 'application/octet-stream', 'X-Filename': encodeURIComponent(kind.name), 'X-Author': encodeURIComponent(author),
        })
        : await request(token, path, JSON.stringify(kind === 'meet' ? { author, meet: true } : { author, message: draft }))
      const sent = parsePost(await response.json())
      if (kind === 'text') {write('')}
      follow.current = true
      merge([sent])
      setFiles(undefined)
    })
  }

  return <section className="conversation" aria-label={'Channel ' + channel}>
    <header className="hub-row">
      {children}
      <button type="button" className="primary" disabled={busy} title="Post a Jitsi meeting invitation to this channel" onClick={() => send('meet')}>
        <WorkspaceIcon name="video" />Meet
      </button>
    </header>
    <div className="posts" ref={log} role="log" aria-label="Messages" onScroll={event => {
      const area = event.currentTarget
      follow.current = area.scrollHeight - area.scrollTop - area.clientHeight < 48
    }}>
      {older && posts.length > 0 && <button type="button" disabled={busy} onClick={() => void run(async () => {
        const previous = await readPosts(await request(token, path + '?before=' + posts[0].id))
        follow.current = false
        setOlder(previous.length === 60)
        merge(previous)
      })}>Earlier messages</button>}
      {!posts.length && !offline && <div className="empty-hub"><h3>Start the conversation</h3><p>Messages, files and Meet invitations are shared with everyone on this team.</p></div>}
      {posts.map(post => <article key={post.id}>
        <span className="avatar" aria-hidden="true">{post.author.slice(0, 1).toUpperCase()}</span>
        <div><strong>{post.author}</strong><time>{new Date(post.created).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</time>
          {post.meeting ? <div className="invite"><WorkspaceIcon name="video" />
            <a href={'https://meet.jit.si/' + encodeURIComponent(post.meeting)} target="_blank" rel="noopener noreferrer">Join Meet</a>
            <small>Jitsi · The host may need to sign in.</small></div>
            : post.filename ? <div><button type="button" className="shared-file" disabled={busy} onClick={() => void run(async () => {
              const response = await request(token, 'files/' + post.id)
              download(await response.blob(), post.filename ?? 'download')
            })}><WorkspaceIcon name="download" />{post.filename} · {fileSize(post.size)}</button></div>
              : <p>{post.message}</p>}
        </div>
      </article>)}
    </div>
    {offline && <p role="status">Reconnecting… If the server key changed, leave and rejoin.</p>}
    {error && <p role="alert">{error}</p>}
    {files && <div className="share-picker">
      <div className="hub-row"><strong>Share a copy · 20 MB max</strong><button type="button" onClick={() => setFiles(undefined)}>Cancel</button></div>
      <button type="button" disabled={busy} onClick={() => fileInput.current?.click()}>Choose from device</button>
      {files.map(item => <button type="button" key={item.id} disabled={busy} onClick={() => {
        void readFile(item.id).then(send, (error_: unknown) => setError(explain(error_)))
      }}>{item.name} · {fileSize(item.size)}</button>)}
    </div>}
    <div className="composer">
      <input type="file" ref={fileInput} hidden aria-label="Share file" onChange={event => {
        const file = event.target.files?.[0]
        if (file) {send(file)}
        event.target.value = ''
      }} />
      <button type="button" disabled={busy} title="Share a file" aria-label="Share a file" onClick={() => void listFiles().then(setFiles, () => setFiles([]))}><WorkspaceIcon name="clip" /></button>
      <textarea aria-label="Message" placeholder={'Message #' + channel} rows={2} value={draft} maxLength={4000} disabled={busy}
        onChange={event => write(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {event.preventDefault(); send('text')}
        }} />
      <button type="button" className="primary" aria-label="Send message" disabled={busy || !draft.trim()} onClick={() => send('text')}><WorkspaceIcon name="send" /></button>
    </div>
  </section>
}

export function Team({ people }: { people: Array<Person> }) {
  const active = useFragment() === 'workspace-team'
  const [session, connect] = useState<Session>()
  const [channel, choose] = useState('general')
  const [names, setNames] = useState<Array<string>>([])
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)
  const [pending, setPending] = useState(false)
  useEffect(() => {
    if (!session || !active) {return}
    let live = true
    const refresh = () => void request(session.token, 'channels').then(readChannels).then(list => {
      if (live) {setNames(list)}
    }).catch(() => { /* The active conversation displays reconnect status. */ })
    refresh()
    const id = window.setInterval(refresh, 5000)
    return () => {live = false; clearInterval(id)}
  }, [active, session])
  return <main hidden={!active} className="hub" id="workspace-team" aria-label="Team" tabIndex={-1}>
    <div className="hub-inner team">
      <header><h2>Team</h2>
        {session && <button type="button" onClick={() => {connect(undefined); setError(''); setAdding(false); choose('general')}}>Leave · {session.author}</button>}
        <a href="#workspace-content">View tasks</a>
      </header>
      {error && <p role="alert">{error}</p>}
      {!session ? <div className="join">
        <form className="hub-box" onSubmit={event => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          const author = String(data.get('author')).trim()
          const token = String(data.get('token')).trim()
          if (!author || !token) {return}
          void (async () => {
            setPending(true)
            setError('')
            try {
              const channels = await readChannels(await request(token, 'channels'))
              setNames(channels)
              connect({ author, token })
            } catch (error_) {setError(explain(error_))} finally {setPending(false)}
          })()
        }}>
          <WorkspaceIcon name="people" />
          <h3>Join your team</h3>
          <p>Chat in channels, share files and invite teammates to Meet.</p>
          <label>Display name<input name="author" list="team-people" maxLength={60} required autoComplete="off" /></label>
          <datalist id="team-people">{people.map(person => <option key={person.id} value={person.name} />)}</datalist>
          <label>Team key<input name="token" type="password" required autoComplete="off" /></label>
          <button type="submit" className="primary" disabled={pending}>{pending ? 'Connecting…' : 'Join team'}</button>
          <small>Ask your host for the key or check your server terminal. Everyone with the key can read every channel. Names are unverified. Messages and files are stored on the team server.</small>
        </form>
      </div> : <>
        {adding && <form className="hub-row" onSubmit={event => {
          event.preventDefault()
          const name = String(new FormData(event.currentTarget).get('channel')).trim().toLowerCase()
          void (async () => {
            setPending(true)
            setError('')
            try {
              const list = await readChannels(await request(session.token, 'channels', name))
              setNames(list)
              choose(name)
              setAdding(false)
            } catch (error_) {setError(explain(error_))} finally {setPending(false)}
          })()
        }}>
          <input name="channel" aria-label="Channel name" placeholder="design-team" required pattern="[a-zA-Z0-9][a-zA-Z0-9_\-]{0,39}" title="Letters a-z, digits, hyphens and underscores" />
          <button type="submit" className="primary" disabled={pending}>Create channel</button>
        </form>}
        <Conversation session={session} key={channel} channel={channel} active={active}>
          <div className="hub-row channels">
            <select aria-label="Channel" value={channel} onChange={event => choose(event.target.value)}>
              {names.map(name => <option key={name} value={name}>#{name}</option>)}
            </select>
            <button type="button" aria-label={adding ? "Cancel" : "New channel"} title={adding ? "Cancel" : "New channel"} onClick={() => setAdding(!adding)}><WorkspaceIcon name="plus" />{adding ? 'Cancel' : 'New channel'}</button>
          </div>
        </Conversation>
      </>}
    </div>
  </main>
}
