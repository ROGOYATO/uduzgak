import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { download, fileSize } from './file-store'
import { explain, parsePost, request, upload } from './team-api'
import type { Post, Session } from './team-api'
import { createPortal } from 'react-dom'
import { ItemPopover } from './ItemPopover'
import { WorkspaceIcon } from './WorkspaceIcon'

type Entry = Post & { filename: string }
const types = {
  people: { icon: 'people', label: 'People', route: /^people$/ },
  list: { icon: 'list', label: 'List', route: /^tasks(?:\/\d+)?$/ },
  chat: { icon: 'chat', label: 'Chat', route: /^chat\/[a-z0-9_-]+$/ },
  note: { icon: 'pencil', label: 'Note', route: /^page\/\d+$/ },
  doc: { icon: 'page', label: 'Document', route: /^page\/\d+$/ },
} as const
interface Item { path: string; kind: keyof typeof types; name: string }
type Directory = { files: Array<Entry>; entries: Array<Item>; error?: string }

function isKind(value: unknown): value is keyof typeof types {
  return typeof value === 'string' && Object.hasOwn(types, value)
}

function isItem(value: unknown): value is Item {
  return !!value && typeof value === 'object' && 'path' in value && typeof value.path === 'string' &&
    'name' in value && typeof value.name === 'string' && 'kind' in value &&
    isKind(value.kind) && types[value.kind].route.test(value.path)
}

async function readDirectory(session: Session): Promise<Directory> {
  const row: unknown = await (await request(session, 'directory')).json()
  if (!row || typeof row !== 'object' || !('files' in row) || !Array.isArray(row.files) ||
      !('entries' in row) || !Array.isArray(row.entries) || !row.entries.every(isItem)) {throw new Error('Invalid folder contents.')}
  return { files: row.files.map(parsePost).filter((item): item is Entry => Boolean(item.filename)), entries: row.entries }
}

// One metadata request per expanded folder, shared by the sidebar and main view.
function directory(session: Session) {
  let data: Directory | undefined
  const listeners = new Set<() => void>()
  let timer: number
  let revision = 0
  async function refresh() {
    const current = ++revision
    window.clearTimeout(timer)
    if (!listeners.size) {return}
    try {
      const result = await readDirectory(session)
      if (current !== revision) {return}
      data = result
    } catch (error) {
      if (current !== revision) {return}
      data = { files: [], entries: [], error: explain(error) }
    }
    for (const listener of listeners) {listener()}
    timer = window.setTimeout(refresh, 15_000)
  }
  function subscribe(listener: () => void) {
    listeners.add(listener)
    if (listeners.size === 1) {void refresh()}
    return () => {
      listeners.delete(listener)
      if (!listeners.size) {revision++; window.clearTimeout(timer)}
    }
  }
  return { subscribe, refresh, snapshot: () => data }
}

const directories = new WeakMap<Session, ReturnType<typeof directory>>()

function inactive() {return () => {}}

export function useSharedFiles(session: Session, active = true) {
  let store = directories.get(session)
  if (!store) {
    store = directory(session)
    directories.set(session, store)
  }
  return useSyncExternalStore(active ? store.subscribe : inactive, store.snapshot)
}

export function refreshFiles(session: Session) {
  void directories.get(session)?.refresh()
}

export function UploadFiles({ session }: { session: Session }) {
  const picker = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function save(files: Array<File>) {
    setError('')
    setBusy(true)
    try {
      for (const file of files) {await upload(session, 'files', file)}
    } catch (error_) {setError(explain(error_))}
    finally {setBusy(false); refreshFiles(session)}
  }
  return <>
    <input hidden type="file" ref={picker} multiple aria-label={'Upload to ' + session.name}
      onChange={event => {
        const files = Array.from(event.currentTarget.files ?? [])
        if (files.length) {void save(files)}
        event.currentTarget.value = ''
      }} />
    <button className="primary" type="button" disabled={busy} onClick={() => picker.current?.click()}>
      <WorkspaceIcon name="upload" />{busy ? 'Uploading…' : 'Upload'}
    </button>
    {error && <span role="alert">{error}</span>}
  </>
}

function ItemLink({ item, session, active }: { item: Item; session: Session; active: boolean }) {
  const [anchor, setAnchor] = useState<HTMLButtonElement>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const type = types[item.kind]
  const label = 'Rename ' + type.label.toLowerCase() + ' ' + item.name
  function close() {setAnchor(undefined); setError('')}
  async function rename(name: string) {
    if (!name || busy) {return}
    setBusy(true)
    try {
      await request(session, 'rename', JSON.stringify({ path: item.path, name }))
      refreshFiles(session)
      close()
      anchor?.focus({ preventScroll: true })
    } catch (error_) {setError(explain(error_))} finally {setBusy(false)}
  }
  return <div className="item-row typed-file">
    <a href={'#workspace-team/' + session.id + '/' + item.path} aria-current={active ? 'page' : undefined}
      aria-description={type.label} title={type.label + ' · ' + item.name}>
      <WorkspaceIcon name={type.icon} /><span>{item.name}</span>
    </a>
    <button type="button" className="item-actions" title={label} aria-label={label} aria-haspopup="dialog"
      onClick={event => setAnchor(event.currentTarget)}><WorkspaceIcon name="pencil" /></button>
    {anchor && createPortal(<ItemPopover anchor={anchor} close={close} label={label} title={'Rename ' + type.label.toLowerCase()}>
      <form onSubmit={event => {
        event.preventDefault()
        void rename(String(new FormData(event.currentTarget).get('name')).trim())
      }}>
        <input name="name" aria-label="New name" required defaultValue={item.name} maxLength={120}
          pattern={String.raw`[^\/]+`} autoComplete="off" />
        {error && <p role="alert">{error}</p>}
        <button type="submit" disabled={busy}>Save</button>
      </form>
    </ItemPopover>, document.body)}
  </div>
}

export function ItemTitle({ session, path }: { session: Session; path: string }) {
  const item = useSharedFiles(session)?.entries.find(entry => entry.path === path)
  if (!item) {return null}
  const type = types[item.kind]
  return <strong title={type.label}><WorkspaceIcon name="chevron" /><WorkspaceIcon name={type.icon} />{item.name}</strong>
}

export function SharedFileLinks({ session, active, expanded }: { session: Session; active: string; expanded?: boolean }) {
  const data = useSharedFiles(session)
  if (!data) {return null}
  if (data.error) {return <small role="status">{data.error}</small>}
  const base = 'workspace-team/' + session.id + '/'
  const byChannel = new Map<string, Array<Entry>>()
  for (const file of data.files) {
    if (!file.channel) {continue}
    const group = byChannel.get(file.channel) ?? []
    group.push(file)
    byChannel.set(file.channel, group)
  }
  function fileLink(file: Entry) {
    const path = base + 'file/' + file.id
    return <div className="item-row" key={file.id}>
      <a className="shared-entry" href={'#' + path} aria-current={active === path ? 'page' : undefined}
        title={file.filename + ' · ' + fileSize(file.size) + ' · ' + file.author}>
        <WorkspaceIcon name="clip" /><span>{file.filename}</span>
        <small aria-hidden="true">{fileSize(file.size)}</small>
      </a>
    </div>
  }
  return <>
    {data.entries.map(item => {
      const file = <ItemLink key={item.path} session={session} item={item} active={active === base + item.path} />
      const files = item.kind === 'chat' && byChannel.get(item.path.slice(5))
      if (!files) {return file}
      return <div className="tree-node chat-branch" key={item.path}>
        {file}
        <details open={expanded || files.some(entry => active === base + 'file/' + entry.id) || undefined}>
          <summary aria-label={'Attachments in ' + item.name}><WorkspaceIcon name="chevron" /></summary>
          <div className="page-tree">{files.map(fileLink)}</div>
        </details>
      </div>
    })}
    {data.files.filter(file => !file.channel).map(fileLink)}
  </>
}

function FileContent({ session, entry }: { session: Session; entry: Entry }) {
  const [text, setText] = useState<string>()
  const [image, setImage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { id, filename } = entry
  useEffect(() => {
    let live = true
    let url = ''
    async function preview() {
      const imageType = /\.(png|jpe?g|gif|webp|avif|bmp)$/i.exec(filename)?.[1].toLowerCase()
      if (!imageType && !/\.(txt|md|csv|json|log)$/i.test(filename)) {return}
      const blob = await (await request(session, 'files/' + id)).blob()
      if (!live) {return}
      if (imageType) {
        url = URL.createObjectURL(blob.slice(0, blob.size, 'image/' + (imageType === 'jpg' ? 'jpeg' : imageType)))
        setImage(url)
      } else {
        const part = await blob.slice(0, 65_536).text()
        if (live) {setText(part + (blob.size > 65_536 ? '…' : ''))}
      }
    }
    void preview().catch((error_: unknown) => {if (live) {setError(explain(error_))}})
    return () => {live = false; if (url) {URL.revokeObjectURL(url)}}
  }, [session, id, filename])
  async function save() {
    setBusy(true)
    try {download(await (await request(session, 'files/' + id)).blob(), filename)}
    catch (error_) {setError(explain(error_))} finally {setBusy(false)}
  }
  return <article className="hub-box shared-preview">
    <header className="hub-row">
      <div className="grow"><h3>{filename}</h3>
        <small>{fileSize(entry.size)} · {entry.author} · {new Date(entry.created).toLocaleString()}</small>
      </div>
      <button className="primary" type="button" disabled={busy} onClick={() => void save()}>
        <WorkspaceIcon name="download" />Download</button>
    </header>
    {image && <img src={image} alt={filename} />}
    {text !== undefined && <pre>{text}</pre>}
    {error && <p role="alert">{error}</p>}
  </article>
}

export function SharedFile({ session, id }: { session: Session; id: string }) {
  const data = useSharedFiles(session)
  if (!data) {return <p role="status">Opening file…</p>}
  const entry = data.files.find(item => String(item.id) === id)
  if (!entry) {return <p role="alert">{data.error ?? 'This file is unavailable.'}</p>}
  return <>
    {entry.channel && <a href={'#workspace-team/' + session.id + '/chat/' + entry.channel}>Chat / {data.entries.find(item => item.path === 'chat/' + entry.channel)?.name}</a>}
    <FileContent key={entry.id} session={session} entry={entry} />
  </>
}
