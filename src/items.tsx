import { useId, useRef, useState } from 'react'
import type { DragEvent, MouseEvent } from 'react'
import { freeName, kindOf, peopleFile, portableFolderName, portableName, splitName } from '../shared/file-kinds.mjs'
import { ApiError, change, changeAccount, download, ownerOf, serverOf, upload } from './api'
import type { Node } from './api'
import { connect, connectTo, disconnect, forgetPlaces, moveToServer, parseConnected, saveConnected, share } from './connections'
import { Icon, KindIcon } from './icons'
import { creatable, fileName, kindNames } from './kinds'
import type { CreatableKind, NewKind } from './kinds'
import { parentOf, pathOf } from './paths'
import { Dialog, Menu } from './ui'
import { flatten, isConnected, open, placeOf, useWorkspace } from './workspace'
import type { Workspace } from './workspace'

const dragType = 'application/x-uduzgak-path'

/** The top folder someone shares with you stays theirs, even if you can change everything in it. */
function mayManage(node: Node, workspace: Workspace) {
  if (node.kind === 'people') {return ownerOf(node.path) === workspace.me}
  return node.access === 'edit' && node.path !== '' && !isConnected(node, workspace)
}

export function mayRename(node: Node, workspace: Workspace) {
  return node.kind !== 'people' && mayManage(node, workspace)
}

/**
 * Makes a double click on a link rename the item, without delaying the single click that opens it.
 * The first click replaces the page, so the second one lands on whatever is there by then.
 */
export function renameOnSecondClick(first: MouseEvent, rename: () => void) {
  if (first.detail !== 1 || first.ctrlKey || first.metaKey || first.shiftKey) {return}
  const controller = new AbortController()
  const { signal } = controller
  const timer = setTimeout(() => controller.abort(), 400)
  window.addEventListener('mousedown', second => {
    clearTimeout(timer)
    if (Math.hypot(second.clientX - first.clientX, second.clientY - first.clientY) > 5) {controller.abort(); return}
    // Whatever opened under the pointer must not react.
    second.preventDefault()
    second.stopPropagation()
    window.addEventListener('click', event => {
      event.preventDefault()
      event.stopPropagation()
    }, { capture: true, signal })
    // The click, if there is one, follows the release at once.
    window.addEventListener('mouseup', () => setTimeout(() => controller.abort()), { capture: true, signal })
    rename()
  }, { capture: true, once: true, signal })
}

export function dragSource(node: Node) {
  // Links can be dragged by themselves, so these have to refuse it.
  if (node.access !== 'edit' || node.kind === 'people' || node.kind === 'server') {return { onDragStart(event: DragEvent) {event.preventDefault()} }}
  return {
    draggable: true,
    onDragStart(event: DragEvent) {
      event.dataTransfer.setData(dragType, node.path)
      event.dataTransfer.effectAllowed = 'move'
    },
  }
}

/** Accepts items dragged from the tree or a folder, and files from the computer. */
export function dropTarget(folder: Node, workspace: Workspace) {
  if (folder.access !== 'edit') {return {}}
  return {
    onDragOver(event: DragEvent<HTMLElement>) {
      if (!event.dataTransfer.types.some(type => type === dragType || type === 'Files')) {return}
      event.preventDefault()
      event.stopPropagation()
      event.currentTarget.dataset.drop = 'true'
    },
    onDragLeave(event: DragEvent<HTMLElement>) {
      delete event.currentTarget.dataset.drop
    },
    onDrop(event: DragEvent<HTMLElement>) {
      event.preventDefault()
      event.stopPropagation()
      delete event.currentTarget.dataset.drop
      const path = event.dataTransfer.getData(dragType)
      if (path) {void moveTo(path, folder, workspace)}
      else {void uploadAll([...event.dataTransfer.files], folder, workspace)}
    },
  }
}

async function moveTo(path: string, folder: Node, { perform, notify, me, home }: Workspace) {
  const name = path.split('/').at(-1) ?? ''
  // Out in the root folder, an item stays on the server it is on.
  const place = folder.path || serverOf(path)
  const to = place + '/' + name
  if (parentOf(path) === place || path === place) {return}
  const moved = await perform(async () => {
    if (serverOf(place) !== serverOf(path) || (!folder.path && ownerOf(path) !== me)) {
      throw new ApiError(400, '“' + name + '” is on another server than that folder. Download it to add a copy there.')
    }
    await change('move', path, { to })
    follow(path, to, home)
  })
  if (!moved) {return}
  notify('Moved “' + name + '” to ' + (folder.name === '/' ? '/' : '“' + folder.name + '”') + '.', async () => {
    const answer = await change('move', to, { to: path })
    follow(to, path, home)
    return answer
  })
}

function isOpen(path: string, home: string) {
  const current = pathOf(location.hash, home)
  return current === path || current.startsWith(path + '/')
}

/** Keeps the page on an item, or inside a folder, whose path changes. */
function follow(from: string, to: string, home: string) {
  if (isOpen(from, home)) {open(to + pathOf(location.hash, home).slice(from.length), home)}
}

/** Adds the folders in a list saved on another device. */
export async function loadConnected(file: File, { me, perform, notify }: Workspace) {
  let added = 0
  if (!await perform(async () => {added = connect(me, parseConnected(await file.text()))})) {return}
  notify(added ? 'Connected ' + (added === 1 ? '1 folder.' : added + ' folders.') : 'You were connected to all of these already.')
}

export async function uploadAll(files: Array<File>, folder: Node, workspace: Workspace) {
  const { perform, notify } = workspace
  for (const file of files) {
    if (folder.name === '/' && kindOf(file.name) === 'folders') {
      await loadConnected(file, workspace)
      return
    }
    // One at a time: each may be as large as the server accepts.
    if (!await perform(() => upload('file', placeOf(folder, workspace), file))) {return}
  }
  if (files.length) {notify(files.length === 1 ? 'Added “' + files[0].name + '”.' : 'Added ' + files.length + ' files.')}
}

/** A name typed right where the item is. Enter or clicking elsewhere saves it, Escape does not. */
function NameField({ label, initial = '', suggestion = '', placeholder = suggestion, extension, save, cancel }: {
  label: string
  initial?: string
  /** The gray name that is used when nothing is typed. */
  suggestion?: string
  placeholder?: string
  extension: string
  save: (title: string, entered: boolean) => Promise<boolean>
  cancel: () => void
}) {
  const [title, setTitle] = useState(initial)
  const input = useRef<HTMLInputElement>(null)
  const finished = useRef(false)

  async function finish(entered: boolean) {
    if (finished.current) {return}
    finished.current = true
    const name = title.trim() || suggestion
    if (!name || name === initial) {cancel(); return}
    setTitle(name)
    if (await save(name, entered)) {return}
    finished.current = false
    input.current?.focus()
  }

  return <form className="name-field" onSubmit={event => {
    event.preventDefault()
    void finish(true)
  }}>
    <input ref={input} aria-label={label} autoFocus maxLength={300} autoComplete="off" spellCheck={false} placeholder={placeholder} value={title}
      onChange={event => setTitle(event.target.value)}
      onFocus={event => {
        const dot = extension ? -1 : title.lastIndexOf('.')
        event.target.setSelectionRange(0, dot > 0 ? dot : title.length)
      }}
      // Switching to another window also blurs the field, but leaves it the active one.
      onBlur={event => {if (document.activeElement !== event.target) {void finish(false)}}}
      onKeyDown={event => {
        if (event.key !== 'Escape') {return}
        event.stopPropagation()
        finished.current = true
        cancel()
      }} />
    {extension && <span className="extension">{extension}</span>}
  </form>
}

function NewName({ folder, kind, close }: { folder: Node; kind: CreatableKind; close: () => void }) {
  const workspace = useWorkspace()
  const { perform, home } = workspace
  const names = new Set(folder.children?.map(child => child.name.toLowerCase()))
  const suggested = freeName(fileName(kind, 'New ' + kindNames[kind].toLowerCase()), name => names.has(name.toLowerCase()))
  const { stem, extension } = splitName(suggested)
  return <span className="naming"><KindIcon kind={kind} />
    <NameField label={'Name of the new ' + kindNames[kind].toLowerCase()} suggestion={stem} extension={extension} cancel={close} save={async (title, entered) => {
      let path = ''
      const done = await perform(async () => {
        path = placeOf(folder, workspace) + '/' + fileName(kind, title)
        await change('create', path, { folder: kind === 'folder' })
      })
      if (done) {close()}
      if (done && entered) {open(path, home)}
      return done
    }} />
  </span>
}

function ConnectField({ close }: { close: () => void }) {
  const { perform, me, home } = useWorkspace()
  return <span className="naming"><KindIcon kind="folders" />
    <NameField label="Folder ID or link" placeholder="Folder ID or link" extension="" cancel={close} save={async text => {
      let folder = ''
      const done = await perform(async () => {
        const { id, server } = await connectTo(me, text)
        // The page finds it by its ID until the server has told its name.
        folder = server + '/' + id
      })
      if (done) {
        close()
        open(folder, home)
      }
      return done
    }} />
  </span>
}

/** The People file has a fixed name, so nobody has to type one. In the root folder, sharing also gives the folder an ID. */
export async function createPeople(folder: Node, { perform, root, home }: Workspace) {
  const path = folder.path + '/' + peopleFile
  if (await perform<object | void>(() => root.children?.includes(folder) ? share(folder.path) : change('create', path, {}))) {open(path, home)}
}

const rootChoices = {
  embed: { icon: 'server', name: 'Keep files here', hint: 'On this computer, ready right away' },
  connect: { icon: 'folders', name: 'Connect to a folder', hint: 'Someone gave you its ID or a link' },
  server: { icon: 'server', name: 'Set up a server', hint: 'Keeps your files, and shares folders' },
} as const

export function KindButtons({ folder, choose, hints = false }: { folder: Node; choose: (kind: NewKind) => void; hints?: boolean }) {
  const { me, home, embed } = useWorkspace()
  const atRoot = folder.name === '/'
  // Sharing the root folder would share everything, so only folders inside it get a People file.
  const mayShare = ownerOf(folder.path) === me && !atRoot && !folder.children?.some(child => child.kind === 'people')
  const extra = (['embed', 'connect', 'server'] as const).filter(kind => atRoot && (kind !== 'embed' || (embed && !home)))
  const kinds = [
    ...creatable.filter(({ kind }) => (home || !atRoot) && (kind !== 'people' || mayShare)).map(entry => ({ ...entry, icon: entry.kind, name: kindNames[entry.kind] })),
    ...extra.map(kind => ({ ...rootChoices[kind], kind, extension: '' })),
  ]
  return kinds.map(({ kind, icon, name, extension, hint }) =>
    <button type="button" key={kind} data-kind={kind} title={hints ? undefined : hint} onClick={() => choose(kind)}>
      <KindIcon kind={icon} />
      {hints ? <span><strong>{name}</strong><small>{hint}</small></span> : name}
      <code>{extension}</code>
    </button>)
}

/** Choosing a type gives a field for the name, to show among the items of the folder. */
export function useCreate(folder: Node) {
  const workspace = useWorkspace()
  const [naming, setNaming] = useState<{ kind: CreatableKind | 'connect'; id: number }>()
  // Another field may have replaced this one by the time the first is saved.
  const close = () => setNaming(now => now === naming ? undefined : now)
  return {
    choose: (kind: NewKind) => {
      if (kind === 'people') {void createPeople(folder, workspace)}
      else if (kind === 'server') {location.hash = '#setup'}
      else if (kind === 'embed') {void workspace.perform(async () => {
        await changeAccount('server-add', { local: true, name: 'My files' })
        forgetPlaces()
      })}
      else {setNaming({ kind, id: Date.now() })}
    },
    field: naming && (naming.kind === 'connect' ? <ConnectField key={naming.id} close={close} />
      : <NewName key={naming.id} folder={folder} kind={naming.kind} close={close} />),
  }
}

export function NewItem({ folder, choose, compact = false }: { folder: Node; choose: (kind: NewKind) => void; compact?: boolean }) {
  const place = folder.name === '/' ? 'the root folder' : folder.name
  return <Menu label="New item" className={compact ? 'quiet square' : 'primary'} trigger={<><Icon name="plus" />{compact ? <span className="hidden">New item in {place}</span> : 'New'}</>}>
    <KindButtons folder={folder} choose={choose} />
  </Menu>
}

export function RenameField({ node, close }: { node: Node; close: () => void }) {
  const { perform, home } = useWorkspace()
  const { stem, extension } = splitName(node.name)
  return <NameField label={'New name for ' + node.name} initial={stem} extension={extension} cancel={close} save={async title => {
    const name = node.kind === 'folder' ? portableFolderName(title) : portableName(title, extension)
    const to = parentOf(node.path) + '/' + name
    const done = to === node.path || await perform(async () => {
      await change('move', node.path, { to })
      follow(node.path, to, home)
    })
    if (done) {close()}
    return done
  }} />
}

/** Moves a folder or file of your root to another of your servers. People keep their access. */
export async function changeServer(node: Node, server: string, { perform, notify, home }: Workspace) {
  notify('Moving “' + node.name + '”…')
  const moved = await perform(async () => {follow(node.path, await moveToServer(node, server), home)})
  if (moved) {notify('Moved “' + node.name + '”. The old server keeps a copy in its trash.')}
}

/** The name of the file that stands for a server in your root folder. */
export function serverName(server: string, { root }: Workspace) {
  const file = root.children?.find(node => node.kind === 'server' && serverOf(node.path) === server)
  return file ? splitName(file.name).stem : server
}

function MoveDialog({ node, close }: { node: Node; close: () => void }) {
  const workspace = useWorkspace()
  const group = useId()
  const [target, setTarget] = useState<string>()
  const { root, servers, me } = workspace
  const server = serverOf(node.path)
  const atTop = parentOf(node.path) === server
  const folders = [...ownerOf(node.path) === me && !atTop ? [root] : [], ...flatten(root).filter(folder => folder.kind === 'folder' && folder.access === 'edit' &&
    serverOf(folder.path) === server && folder.path !== node.path && !folder.path.startsWith(node.path + '/') && folder.path !== parentOf(node.path))]
  const others = atTop ? servers.filter(({ id }) => id !== server) : []
  return <Dialog title={<>Move “{node.name}”</>} close={close}>
    <form onSubmit={event => {
      event.preventDefault()
      const folder = folders.find(entry => entry.path === target)
      if (target === undefined) {return}
      close()
      if (!folder) {void changeServer(node, target, workspace); return}
      void moveTo(node.path, folder, workspace)
    }}>
      {folders.length + others.length ? <fieldset className="choices">
        <legend>{others.length ? 'Choose a folder or another server' : 'Choose a folder'}</legend>
        {folders.map(folder => <label key={folder.path}>
          <input type="radio" name={group} checked={target === folder.path} onChange={() => setTarget(folder.path)} />
          <KindIcon kind="folder" />{'/' + folder.path.split('/').slice(1).join('/')}
        </label>)}
        {others.map(({ id }) => <label key={id}>
          <input type="radio" name={group} checked={target === id} onChange={() => setTarget(id)} />
          <KindIcon kind="server" />{serverName(id, workspace)}
        </label>)}
      </fieldset> : <p>There is no other folder to move it to. Create one first.</p>}
      <p className="hint">People who can open the new folder can open this item too, unless its People file says otherwise.</p>
      <div className="actions"><button type="submit" className="primary" disabled={target === undefined}>Move</button></div>
    </form>
  </Dialog>
}

export function ItemMenu({ node, rename }: { node: Node; rename: () => void }) {
  const workspace = useWorkspace()
  const { perform, notify, me, home } = workspace
  const [moving, setMoving] = useState(false)
  const editable = mayManage(node, workspace)
  const downloadable = !['folder', 'chat', 'people', 'server', 'folders'].includes(node.kind)
  const people = node.kind === 'people'
  const movable = editable && !people && node.kind !== 'server'
  const { id } = node

  if (id && isConnected(node, workspace)) {
    return <Menu rightClick label={'Actions for ' + node.name}>
      <button type="button" onClick={() => {void perform(async () => {
        disconnect(me, id)
        if (isOpen(node.path, home)) {open('', home)}
      }).then(() => notify('Removed “' + node.name + '” from your root folder. You can connect to it again.', async () => {
        connect(me, [{ id, name: node.name, owner: ownerOf(node.path) }])
        return {}
      }))}}>Remove from my root folder</button>
    </Menu>
  }
  if (node.kind === 'folders') {
    return <Menu rightClick label={'Actions for ' + node.name}><button type="button" onClick={() => saveConnected(me)}>Download</button></Menu>
  }
  if (!downloadable && !editable) {return null}

  async function remove() {
    let undo = ''
    const done = await perform(async () => {
      ({ undo } = await change('delete', node.path, {}))
      if (isOpen(node.path, home)) {open(parentOf(node.path), home)}
    })
    if (!done) {return}
    notify(people ? 'Stopped sharing this folder.' : 'Deleted “' + node.name + '”.', () => change('restore', node.path, { id: undo }))
  }

  return <>
    <Menu rightClick label={'Actions for ' + node.name}>
      {downloadable && <button type="button" onClick={() => {void perform(() => download(node.path))}}>Download</button>}
      {editable && !people && <button type="button" onClick={rename}>Rename</button>}
      {movable && <button type="button" onClick={() => setMoving(true)}>Move…</button>}
      {(movable || (people && editable)) && <button type="button" className="danger" onClick={() => {void remove()}}>{people ? 'Stop sharing' : 'Delete'}</button>}
    </Menu>
    {moving && <MoveDialog node={node} close={() => setMoving(false)} />}
  </>
}
