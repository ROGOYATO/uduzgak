import { useCallback, useEffect, useMemo, useState } from 'react'
import { change, read } from './api'
import type { Account, Node } from './api'
import { ChatView } from './ChatView'
import { FileView } from './FileView'
import { FolderView } from './FolderView'
import { messageOf, useLive } from './hooks'
import { Icon } from './icons'
import { ItemMenu, mayRename, RenameField } from './items'
import { ListView } from './ListView'
import { hrefOf, pathOf, useHash } from './paths'
import { PeopleView } from './PeopleView'
import { Sidebar } from './Sidebar'
import { TextView } from './TextView'
import { Name, Notice } from './ui'
import { arrange, findNode, ownerOf, trailTo, useWorkspace, WorkspaceContext } from './workspace'
import type { Workspace } from './workspace'

interface Toast { id: number; text: string; alert?: boolean; undo?: () => Promise<object> }

async function loadRoot(me: string): Promise<Node> {
  const { children, shared } = await read('tree')
  return { name: '/', path: me, kind: 'folder', access: 'edit', modified: 0, children: arrange([...children, ...shared], me) }
}

function ItemView({ node }: { node: Node }) {
  switch (node.kind) {
    case 'folder': return <FolderView node={node} />
    case 'list': return <ListView node={node} />
    case 'chat': return <ChatView node={node} />
    case 'note':
    case 'doc': return <TextView node={node} />
    case 'people': return <PeopleView node={node} />
    case 'file': return <FileView node={node} />
  }
}

function PathHeading({ root, node, renaming, setRenaming }: { root: Node; node: Node; renaming: boolean; setRenaming: (renaming: boolean) => void }) {
  const { path } = node
  const trail = trailTo(root, path)
  const owner = ownerOf(path)
  const renamable = mayRename(node, useWorkspace())
  return <h1 className="path">
    {trail.map((step, index) => {
      const last = index === trail.length - 1
      const label = index ? <Name>{step.name}</Name> : <span className="slash">/</span>
      return <span key={step.path}>
        {index > 1 && <span className="slash" aria-hidden="true">/</span>}
        {!last && <a href={hrefOf(step.path, root.path)} aria-label={index ? undefined : 'Root folder'}>{label}</a>}
        {last && renaming && <RenameField node={node} close={() => setRenaming(false)} />}
        {last && !renaming && (renamable ? <button type="button" aria-current="page" title="Rename" onClick={() => setRenaming(true)}>{label}</button> : <span aria-current="page">{label}</span>)}
      </span>
    })}
    {owner !== root.path && <small>from {owner}{node.access === 'view' && ', view only'}</small>}
  </h1>
}

export function Desk({ me, enter }: { me: string; enter: (account: Account) => void }) {
  const { data: root, error, reload } = useLive(() => loadRoot(me), 4)
  const [toast, setToast] = useState<Toast>()
  const path = pathOf(useHash(), me)
  const node = root && findNode(root, path)
  // Opening another item closes the sidebar on small screens.
  const [sidebarAt, setSidebarAt] = useState<string>()
  const sidebar = sidebarAt === path
  const [renaming, setRenaming] = useState<string>()

  useEffect(() => {
    const name = path === me ? '/' : path.split('/').at(-1)
    document.title = name + ' · uduzgak'
  }, [path, me])

  useEffect(() => {
    if (!toast || toast.alert) {return}
    const timer = setTimeout(() => setToast(undefined), 8000)
    return () => clearTimeout(timer)
  }, [toast])

  const notify = useCallback((text: string, undo?: Toast['undo']) => setToast({ id: Date.now(), text, undo }), [])
  const perform = useCallback(async <Result,>(action: () => Promise<Result>) => {
    try {
      await action()
      await reload()
      return true
    } catch (error_) {
      setToast({ id: Date.now(), text: messageOf(error_), alert: true })
      return false
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only reads the latest state
  }, [me])
  const workspace = useMemo<Workspace | null>(() => root ? { me, root, refresh: reload, perform, notify, rename: setRenaming } : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- same as above
    [me, root, perform, notify])

  if (!workspace || !root) {return <main className="center">{error ? <Notice alert>{error}</Notice> : <p role="status">Opening…</p>}</main>}
  return <WorkspaceContext value={workspace}>
    <div className="desk">
      <a className="skip" href="#content" onClick={event => {
        event.preventDefault()
        document.querySelector<HTMLElement>('#content')?.focus()
      }}>Skip to content</a>
      <Sidebar path={path} open={sidebar} close={() => setSidebarAt(undefined)} signOut={() => {
        change('account/logout', undefined, {}).then(enter, (error_: unknown) => setToast({ id: Date.now(), text: messageOf(error_), alert: true }))
      }} />
      <main id="content" tabIndex={-1}>
        <header className="top">
          <button type="button" className="quiet square sidebar-toggle" aria-label="Files" aria-expanded={sidebar} onClick={() => setSidebarAt(path)}><Icon name="sidebar" /></button>
          {node ? <PathHeading root={root} node={node} renaming={renaming === path} setRenaming={next => setRenaming(next ? path : undefined)} /> : <h1 className="path">Not found</h1>}
          {node && node !== root && <ItemMenu node={node} rename={() => setRenaming(path)} />}
        </header>
        {error && <Notice alert>{error}</Notice>}
        {node ? <ItemView key={node.path} node={node} /> : <div className="empty">
          <p>This was moved or deleted, or it is no longer shared with you.</p>
          <a className="button" href="#/">Open the root folder</a>
        </div>}
      </main>
      {toast && <div className="toast" key={toast.id} role={toast.alert ? 'alert' : 'status'}>
        <span>{toast.text}</span>
        {toast.undo && <button type="button" onClick={() => {
          setToast(undefined)
          if (toast.undo) {void perform(toast.undo)}
        }}>Undo</button>}
        <button type="button" className="quiet square" aria-label="Dismiss" onClick={() => setToast(undefined)}><Icon name="close" /></button>
      </div>}
    </div>
  </WorkspaceContext>
}
