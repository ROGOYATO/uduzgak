import { useEffect, useState } from 'react'
import { WorkspaceIcon } from './WorkspaceIcon'
import { request, explain } from './team-api'
import type { Session } from './team-api'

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

export function TeamCollection({ session, listId }: { session: Session; listId?: string }) {
  const path = listId ? 'tasks/' + listId : 'tasks'
  const [tasks, setTasks] = useState<Array<Todo>>([])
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
        const rows = await readTasks(await request(session, path))
        if (live) {setTasks(rows); setLoaded(true); setOffline(false)}
      } catch {if (live) {setOffline(true)}}
      if (live) {timer = window.setTimeout(refresh, 4000)}
    }
    void refresh()
    return () => {live = false; clearTimeout(timer)}
  }, [session, busy, path])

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
      setTasks(await readTasks(await request(session, path, JSON.stringify(data))))
      form?.reset()
    })
  }

  function isDone(item: Todo) {
    return pendingTask === item.id ? !item.done : item.done
  }

  return <>
    {offline && <p role="status">Reconnecting… Check your team key if the server restarted.</p>}
    {error && <p role="alert">{error}</p>}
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
  </>
}
