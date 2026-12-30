import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { JoinTeam } from './TeamAccount'
import type { Organize } from './ItemActions'
import type { WorkspaceState } from './domain/workspace'
import type { useTeams } from './TeamAccount'
import { WorkspaceIcon } from './WorkspaceIcon'
import { useFragment } from './WorkspaceSectionNavigation'
import { download, fileSize, listFiles, readFile } from './file-store'
import type { LocalFile } from './file-store'

import { request, readPosts, explain, parsePost, upload } from './team-api'
import type { Session, Post } from './team-api'
import { Meet } from './Meet'
import { teamTools, TeamPeople } from './TeamDirectory'
import { TeamCollection } from './TeamCollection'

async function readChannels(response: Response) {
  const data: unknown = await response.json()
  if (!Array.isArray(data) || !data.every(item => typeof item === 'string')) {throw new Error('Invalid channel list.')}
  return data
}

function Conversation({ session, channel, active, children }: { session: Session; channel: string; active: boolean; children: React.ReactNode }) {
  const [posts, setPosts] = useState<Array<Post>>([])
  const [draft, write] = useState('')
  const [error, setError] = useState('')
  const [offline, setOffline] = useState(false)
  const [busy, setBusy] = useState(false)
  const [attendance, setAttendance] = useState(0)
  const [older, setOlder] = useState(false)
  const [files, setFiles] = useState<Array<LocalFile>>()
  const fileInput = useRef<HTMLInputElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const path = 'channels/' + encodeURIComponent(channel)
  const { author } = session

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
        const response = await request(session, path)
        const batch = await readPosts(response)
        if (!live) {return}
        setAttendance(Number(response.headers.get('X-Meet-Count')))
        if (first) {setOlder(batch.length === 60); first = false}
        merge(batch)
        setOffline(false)
      } catch {if (live) {setOffline(true)}}
      if (live) {timer = window.setTimeout(poll, 2500)}
    }
    void poll()
    return () => {live = false; window.clearTimeout(timer)}
  }, [active, path, session])

  useLayoutEffect(() => {
    if (log.current && follow.current) {log.current.scrollTop = log.current.scrollHeight}
  }, [posts, active])

  async function run(action: () => Promise<void>) {
    setError('')
    setBusy(true)
    try {await action()} catch (error_) {setError(explain(error_))} finally {setBusy(false)}
  }

  function send(kind: 'text' | File) {
    if (busy || (kind === 'text' && !draft.trim())) {return}
    void run(async () => {
      const response = typeof kind !== 'string'
        ? await upload(session, path, kind)
        : await request(session, path, JSON.stringify({ author, message: draft }))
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
      {active && <Meet session={session} channel={channel} attendance={attendance} />}
    </header>
    <div className="posts" ref={log} role="log" aria-label="Messages" onScroll={event => {
      const area = event.currentTarget
      follow.current = area.scrollHeight - area.scrollTop - area.clientHeight < 48
    }}>
      {older && posts.length > 0 && <button type="button" disabled={busy} onClick={() => void run(async () => {
        const previous = await readPosts(await request(session, path + '?before=' + posts[0].id))
        follow.current = false
        setOlder(previous.length === 60)
        merge(previous)
      })}>Earlier messages</button>}
      {!posts.length && !offline && <div className="empty-hub"><h3>Start the conversation</h3><p>Messages and files are shared with everyone on this team.</p></div>}
      {posts.map(post => <article key={post.id}>
        <span className="avatar" aria-hidden="true">{post.author.slice(0, 1).toUpperCase()}</span>
        <div><strong>{post.author}</strong><time>{new Date(post.created).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</time>
          {post.filename ? <div><button type="button" className="shared-file" disabled={busy} onClick={() => void run(async () => {
              const response = await request(session, 'files/' + post.id)
              download(await response.blob(), post.filename ?? 'download')
            })}><WorkspaceIcon name="download" />{post.filename} · {fileSize(post.size)}</button></div>
              : <p>{post.message}</p>}
        </div>
      </article>)}
    </div>
    {offline && <p role="status">Reconnecting… If the server key changed, leave and rejoin.</p>}
    {error && <p role="alert">{error}</p>}
    {files && <div className="share-picker">
      <div className="hub-row"><strong>Share a local file with {session.name} · 20 MB max</strong><button type="button" onClick={() => setFiles(undefined)}>Cancel</button></div>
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

function TeamChat({ session, active }: { session: Session; active: boolean }) {
  const [channel, choose] = useState('general')
  const [names, setNames] = useState(['general'])
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)
  const [pending, setPending] = useState(false)
  useEffect(() => {
    if (!active) {return}
    let live = true
    const refresh = () => void request(session, 'channels').then(readChannels).then(list => {
      if (live) {setNames(list)}
    }).catch(() => { /* The active conversation displays reconnect status. */ })
    refresh()
    const id = window.setInterval(refresh, 5000)
    return () => {live = false; clearInterval(id)}
  }, [active, session])
  return <>
    {error && <p role="alert">{error}</p>}
    {adding && <form className="hub-row" onSubmit={event => {
      event.preventDefault()
      const name = String(new FormData(event.currentTarget).get('channel')).trim().toLowerCase()
      void (async () => {
        setPending(true)
        setError('')
        try {
          const list = await readChannels(await request(session, 'channels', name))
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
  </>
}

export function Team({ teams, places, organize }: { organize: Organize; teams: ReturnType<typeof useTeams>; places?: WorkspaceState['teamPlaces'] }) {
  const fragment = useFragment()
  const [root, id, tab] = fragment.split('/')
  const active = root === 'workspace-team'
  const session = teams.sessions.find(item => item.id === id)
  const parent = teams.sessions.find(item => item.id === session?.parent)
  const children = session ? teams.sessions.filter(item => item.parent === session.id) : []
  const tool = session && teamTools.find(([name]) => name === tab)
  const view = tool?.[0]
  const folder = places?.find(place => place.id === id)?.folder
  return <main hidden={!active} className="hub" id="workspace-team" aria-label={session?.name ?? 'Join team'} tabIndex={-1}>
    <div className="hub-inner team">
      <header>
        {session ? <div className="team-path">
          <a href="#workspace-pages" aria-label="Root folder">/ {folder?.split('/').join(' / ')}</a>
          {parent && <a href={'#workspace-team/' + parent.id + '/'}>{parent.name} /</a>}
          <h2>{tool ? <a href={'#workspace-team/' + session.id + '/'}>{session.name}</a> : session.name}</h2>
          {tool && <strong><WorkspaceIcon name="chevron" />{tool[1]}</strong>}
        </div> : <h2>Join team</h2>}
        {session?.demo && <small title="Cleared when the local server restarts">Temporary</small>}
        {session && !tool && !session.demo && (!session.owner || session.owner === session.author) &&
          <button type="button" aria-haspopup="dialog" onClick={event => organize({ kind: 'shared', parent: session.id }, event.currentTarget)}>
            <WorkspaceIcon name="plus" />New folder</button>}
        {session ? !tool && !session.owner && <button type="button" disabled={teams.pending} onClick={() => teams.leave(session)}>Leave team</button>
          : <a href="#workspace-content">View tasks</a>}
        {!tool && teams.username && <button type="button" disabled={teams.pending} onClick={() => void teams.change('logout')}>Sign out · @{teams.username}</button>}
      </header>
      {teams.error && <p role="alert">{teams.error}</p>}
      {active && !session && <JoinTeam teams={teams} />}
      {session && !tool && <nav className="team-contents" aria-label="Team folder">
        {children.map(child => <a key={child.id} href={'#workspace-team/' + child.id + '/'}>
          <WorkspaceIcon name="teamFolder" /><span>{child.name}</span><WorkspaceIcon name="chevron" />
        </a>)}
        {teamTools.map(([name, label, icon]) => <a key={name} href={'#workspace-team/' + session.id + '/' + name}>
          <WorkspaceIcon name={icon} /><span>{label}</span><WorkspaceIcon name="chevron" />
        </a>)}
      </nav>}
      {teams.sessions.map(item => {
        const visible = active && item === session && view === 'chat'
        return <div className="team-chat" key={item.id + ':' + item.author} hidden={!visible}>
          <TeamChat session={item} active={visible} />
        </div>
      })}
      {session && view === 'people' && <TeamPeople session={session} key={session.id + session.author} />}
      {session && (view === 'tasks' || view === 'files') && <TeamCollection session={session} view={view} key={session.id + view + session.author} />}
    </div>
  </main>
}
