import { useCallback, useEffect, useEffectEvent, useMemo, useState } from 'react'
import { changeAccount, ownerOf } from './api'
import type { Account, Node } from './api'
import { ChatView } from './ChatView'
import { ClosedFolder } from './ClosedFolder'
import { connectTo, findClosed, findMoved, loadRoot } from './connections'
import { FoldersView } from './FoldersView'
import { FileView } from './FileView'
import { FolderView } from './FolderView'
import { messageOf, useLive, useStored } from './hooks'
import { Icon } from './icons'
import { ItemMenu, mayRename, RenameField } from './items'
import { ListView } from './ListView'
import { hrefOf, pathOf, useHash } from './paths'
import { PeopleView } from './PeopleView'
import { ServerView } from './ServerView'
import { SetupView } from './SetupView'
import { Sidebar } from './Sidebar'
import { TextView } from './TextView'
import { Name, Notice } from './ui'
import { findNode, open, trailTo, useWorkspace, WorkspaceContext } from './workspace'
import type { Workspace } from './workspace'

interface Toast { id: number; text: string; alert?: boolean; undo?: () => Promise<object> }

function ItemView({ node }: { node: Node }) {
  switch (node.kind) {
    case 'server': return <ServerView node={node} />
    case 'folders': return <FoldersView />
    case 'folder': return node.problem ? <ClosedFolder node={node} problem={node.problem} /> : <FolderView node={node} />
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
  const workspace = useWorkspace()
  const renamable = mayRename(node, workspace)
  return <h1 className="path">
    {trail.map((step, index) => {
      const last = index === trail.length - 1
      const label = index ? <Name>{step.name}</Name> : <span className="slash">/</span>
      return <span key={step.path}>
        {index > 1 && <span className="slash" aria-hidden="true">/</span>}
        {!last && <a href={hrefOf(step.path, workspace.home)} aria-label={index ? undefined : 'Root folder'}>{label}</a>}
        {last && renaming && <RenameField node={node} close={() => setRenaming(false)} />}
        {last && !renaming && (renamable ? <button type="button" aria-current="page" title="Rename" onClick={() => setRenaming(true)}>{label}</button> : <span aria-current="page">{label}</span>)}
      </span>
    })}
    {owner && owner !== workspace.me && <small>from {owner}{node.access === 'view' && ', view only'}</small>}
  </h1>
}

export function Desk({ me, embed, enter }: { me: string; embed: boolean; enter: (account: Account) => void }) {
  const { data, error, reload } = useLive(() => loadRoot(me), 4)
  const root = data?.node
  const home = data?.home ?? ''
  const [toast, setToast] = useState<Toast>()
  const hash = useHash()
  const path = pathOf(hash, home)
  const setup = hash.startsWith('#setup')
  const [stored, setTarget] = useStored('uduzgak.target.' + me)
  const moved = root && !findNode(root, path) ? findMoved(root, path) : undefined
  const node = root && (findNode(root, moved ?? path) ?? findClosed(root, path))
  // Opening another item closes the sidebar on small screens.
  const [sidebarAt, setSidebarAt] = useState<string>()
  const sidebar = sidebarAt === path
  const [renaming, setRenaming] = useState<string>()

  useEffect(() => {
    const name = setup ? 'Set up a server' : path === '' ? '/' : path.split('/').at(-1)
    document.title = name + ' · uduzgak'
  }, [path, setup])

  useEffect(() => {
    if (moved) {location.replace(hrefOf(moved, home))}
  }, [moved, home])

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
  const ready = root !== undefined
  const join = useEffectEvent((link: string) => perform(async () => {
    open('', home)
    const { id, server } = await connectTo(me, link)
    open(server + '/' + id, home)
  }))
  useEffect(() => {
    if (!ready || !hash.startsWith('#join=')) {return}
    const timer = setTimeout(() => {void join(hash)})
    return () => clearTimeout(timer)
  }, [ready, hash])
  const workspace = useMemo<Workspace | null>(() => {
    if (!data) {return null}
    const { node: node_, servers } = data
    const target = servers.some(({ id }) => id === stored) ? stored : home
    return { me, embed, root: node_, servers, home, target, setTarget, refresh: reload, perform, notify, rename: setRenaming }
  },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- same as above
    [me, embed, data, stored, perform, notify])

  if (!workspace || !root) {return <main className="center">{error ? <Notice alert>{error}</Notice> : <p role="status">Opening…</p>}</main>}
  return <WorkspaceContext value={workspace}>
    <div className="desk">
      <a className="skip" href="#content" onClick={event => {
        event.preventDefault()
        document.querySelector<HTMLElement>('#content')?.focus()
      }}>Skip to content</a>
      <Sidebar path={path} open={sidebar} close={() => setSidebarAt(undefined)} signOut={() => {
        changeAccount('account/logout', {}).then(enter, (error_: unknown) => setToast({ id: Date.now(), text: messageOf(error_), alert: true }))
      }} />
      <main id="content" tabIndex={-1}>
        <header className="top">
          <button type="button" className="quiet square sidebar-toggle" aria-label="Files" aria-expanded={sidebar} onClick={() => setSidebarAt(path)}><Icon name="sidebar" /></button>
          {setup ? <h1 className="path">Set up a server</h1> : node ? <PathHeading root={root} node={node} renaming={renaming === path} setRenaming={next => setRenaming(next ? path : undefined)} /> : <h1 className="path">Not found</h1>}
          {!setup && node && node !== root && <ItemMenu node={node} rename={() => setRenaming(path)} />}
        </header>
        {error && <Notice alert>{error}</Notice>}
        {setup ? <SetupView key={hash} hash={hash} /> : node ? <ItemView key={node.path + (node.problem ?? '')} node={node} /> : <div className="empty">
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
