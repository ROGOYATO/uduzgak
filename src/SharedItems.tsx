import { useEffect, useState } from 'react'
import { ItemPopover } from './ItemPopover'
import { refreshFiles } from './SharedFiles'
import { WorkspaceIcon } from './WorkspaceIcon'
import { explain, request } from './team-api'
import type { Session } from './team-api'

const choices = [
  ['list', 'List', 'list'],
  ['chat', 'Chat', 'chat'],
  ['note', 'Note', 'pencil'],
  ['doc', 'Document', 'page'],
] as const

export function AddSharedItem({ session }: { session: Session }) {
  const [anchor, setAnchor] = useState<HTMLButtonElement>()
  const [choice, setChoice] = useState<typeof choices[number]>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  function back() {setChoice(undefined); setError('')}
  function close() {setAnchor(undefined); back()}
  async function create(name: string) {
    if (!choice || busy || !name) {return}
    setBusy(true)
    setError('')
    try {
      const kind = choice[0]
      const response = await request(session, 'items', JSON.stringify({ kind, name }))
      const row: unknown = await response.json()
      if (!row || typeof row !== 'object' || !('path' in row) || typeof row.path !== 'string' ||
        !/^(chat\/[a-z0-9_-]+|(tasks|page)\/\d+)$/.test(row.path)) {throw new Error('Invalid item.')}
      const path = row.path
      refreshFiles(session)
      if (anchor?.isConnected) {
        window.location.hash = 'workspace-team/' + session.id + '/' + path
        close()
      }
    } catch (error_) {setError(explain(error_))} finally {setBusy(false)}
  }
  return <>
    <button type="button" aria-haspopup="dialog" onClick={event => setAnchor(event.currentTarget)}>
      <WorkspaceIcon name="plus" />New item</button>
    {anchor && <ItemPopover label="New item" title={choice ? 'New ' + choice[1].toLowerCase() : 'New item'}
      anchor={anchor} close={close} back={choice ? back : undefined}>
      {choice ? <form onSubmit={event => {
        event.preventDefault()
        void create(String(new FormData(event.currentTarget).get('name')).trim())
      }}>
        <input required name="name" autoComplete="off" aria-label={choice[1] + ' name'} placeholder={choice[1] + ' name'}
          maxLength={120} pattern={String.raw`[^\/]+`} />
        {error && <p role="alert">{error}</p>}
        <button type="submit" disabled={busy}>Create {choice[1].toLowerCase()}</button>
      </form> : <div className="item-choices">
        {choices.map(option => <button key={option[0]} type="button" onClick={() => setChoice(option)}>
          <WorkspaceIcon name={option[2]} />{option[1]}</button>)}
      </div>}
    </ItemPopover>}
  </>
}

async function readPage(session: Session, id: string, body?: string) {
  const data: unknown = await (await request(session, 'pages/' + id, body)).json()
  if (!data || typeof data !== 'object' || !('revision' in data) || typeof data.revision !== 'number' ||
      !('content' in data) || typeof data.content !== 'string') {throw new Error('Invalid document.')}
  return { content: data.content, revision: data.revision }
}

export function SharedPage({ session, id }: { session: Session; id: string }) {
  const [saved, setSaved] = useState<Awaited<ReturnType<typeof readPage>>>()
  const [draft, write] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let live = true
    void readPage(session, id).then(page => {
      if (live) {setSaved(page); write(page.content)}
    }).catch((error_: unknown) => {if (live) {setError(explain(error_))}})
    return () => {live = false}
  }, [session, id])
  async function save() {
    if (!saved || busy) {return}
    setBusy(true)
    setError('')
    try {setSaved(await readPage(session, id, JSON.stringify({ content: draft, revision: saved.revision })))}
    catch (error_) {setError(explain(error_))} finally {setBusy(false)}
  }
  return <div className="page-paper">
    {saved && <>
      <textarea aria-label="Page content" placeholder="Start writing…" value={draft} onChange={event => write(event.target.value)} />
      <div className="hub-row"><small role="status">{saved.content === draft ? 'Saved' : 'Unsaved changes'}</small>
        <button type="button" className="primary" disabled={busy || draft === saved.content} onClick={() => void save()}>Save</button>
      </div>
    </>}
    {error && <p role="alert">{error}</p>}
  </div>
}
