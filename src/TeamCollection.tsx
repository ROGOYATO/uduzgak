import { useEffect, useRef, useState } from 'react'
import { WorkspaceIcon } from './WorkspaceIcon'
import { download, fileSize } from './file-store'
import { request, readPosts, explain, upload } from './team-api'
import type { Session, Post } from './team-api'

interface Todo { id: number; title: string; done: boolean }
type TaskChange = { action: 'set'; id: number; done: boolean } | { action: 'add'; title: string } | { action: 'delete'; id: number }

async function readTasks(response: Response): Promise<Array<Todo>> {
  const rows: unknown = await response.json()
  if (!Array.isArray(rows)) {throw new Error('Invalid team list.')}
  return rows.map((row: unknown) => {
    if (!row || typeof row !== 'object' || !('id' in row) || typeof row.id !== 'number' ||
      !('title' in row) || typeof row.title !== 'string' || !('done' in row)) {throw new Error('Invalid task.')}
    return { id: row.id, title: row.title, done: row.done === 1 }
  })
}

export function TeamCollection({ session, view }: { session: Session; view: 'tasks' | 'files' }) {
  const picker = useRef<HTMLInputElement>(null)
  const [tasks, setTasks] = useState<Array<Todo>>([])
  const [files, setFiles] = useState<Array<Post>>([])
  const [error, setError] = useState('')
  const [pendingTask, setPendingTask] = useState<number>()
  const [busy, setBusy] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [offline, setOffline] = useState(false)
  useEffect(() => {
    if (busy) {return}
    let live = true
    let timer: number
    async function refresh() {
      try {
        const response = await request(session, view)
        if (view === 'tasks') {
          const rows = await readTasks(response)
          if (live) {setTasks(rows)}
        } else {
          const rows = await readPosts(response)
          if (live) {setFiles(rows)}
        }
        if (live) {setLoaded(true); setOffline(false)}
      } catch {if (live) {setOffline(true)}}
      if (live) {timer = window.setTimeout(refresh, 4000)}
    }
    void refresh()
    return () => {live = false; clearTimeout(timer)}
  }, [session, view, busy])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {await action()} catch (error_) {setError(explain(error_))} finally {
      setBusy(false)
      setPendingTask(undefined)
    }
  }

  function change(data: TaskChange, form?: HTMLFormElement) {
    if (data.action === 'set') {setPendingTask(data.id)}
    void run(async () => {
      setTasks(await readTasks(await request(session, 'tasks', JSON.stringify(data))))
      form?.reset()
    })
  }

  function isDone(item: Todo) {
    return pendingTask === item.id ? !item.done : item.done
  }

  return <>
    {offline && <p role="status">Reconnecting… Check your team key if the server restarted.</p>}
    {error && <p role="alert">{error}</p>}
    {view === 'tasks' ? <>
      <form className="hub-row" onSubmit={event => {
        event.preventDefault()
        const title = String(new FormData(event.currentTarget).get('title')).trim()
        if (title) {change({ action: 'add', title }, event.currentTarget)}
      }}>
        <input name="title" className="grow" required maxLength={300} aria-label="New team task" disabled={busy} placeholder={'Add a task for ' + session.name} />
        <button type="submit" disabled={busy} className="primary">Add task</button>
      </form>
      <ul className="hub-list">{tasks.map(item => <li key={item.id}>
        <label className="grow"><input type="checkbox" disabled={busy} checked={isDone(item)}
          onChange={() => change({ action: 'set', id: item.id, done: !item.done })} />
          {isDone(item) ? <s>{item.title}</s> : item.title}
        </label>
        <button type="button" disabled={busy} aria-label={'Delete ' + item.title} onClick={() => {
          if (window.confirm('Delete this task for everyone in ' + session.name + '?')) {change({ action: 'delete', id: item.id })}
        }}><WorkspaceIcon name="trash" /></button>
      </li>)}</ul>
      {loaded && !tasks.length && <p className="empty-hub">Everyone in {session.name} can add and complete tasks here.</p>}
    </> : <>
      <div className="hub-row"><p>Files shared in all channels of {session.name}</p>
        <button type="button" disabled={busy} className="primary" onClick={() => picker.current?.click()}>
          <WorkspaceIcon name="upload" />Share in #general
        </button>
        <input type="file" hidden ref={picker} aria-label="Upload to general" onChange={event => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) {void run(async () => {await upload(session, 'channels/general', file)})}
        }} />
      </div>
      <ul className="hub-list">{files.map(item => <li key={item.id}>
        <WorkspaceIcon name="clip" />
        <div className="grow">{item.filename}<small>#{item.channel} · {item.author} · {fileSize(item.size)}</small></div>
        <button type="button" disabled={busy} aria-label={'Download ' + item.filename} onClick={() => void run(async () => {
          download(await (await request(session, 'files/' + item.id)).blob(), item.filename ?? 'download')
        })}><WorkspaceIcon name="download" /></button>
      </li>)}</ul>
      {loaded && !files.length && <p className="empty-hub">No shared files yet.</p>}
    </>}
  </>
}
