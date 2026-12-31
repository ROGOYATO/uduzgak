import { useId, useRef, useState } from 'react'
import type { DragEvent, MouseEvent } from 'react'
import { freeName, peopleFile, portableFolderName, portableName, splitName } from '../shared/file-kinds.mjs'
import { change, download, upload } from './api'
import type { Node } from './api'
import { Icon, KindIcon } from './icons'
import { creatable, fileName, kindNames } from './kinds'
import type { CreatableKind } from './kinds'
import { parentOf, pathOf } from './paths'
import { Dialog, Menu } from './ui'
import { flatten, open, ownerOf, useWorkspace } from './workspace'
import type { Workspace } from './workspace'

const dragType = 'application/x-uduzgak-path'

/** The top folder someone shares with you stays theirs, even if you can change everything in it. */
function mayManage(node: Node, { root, me }: Workspace) {
  if (node.kind === 'people') {return ownerOf(node.path) === me}
  return node.access === 'edit' && node.path.includes('/') && (ownerOf(node.path) === me || !root.children?.includes(node))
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
  if (node.access !== 'edit' || node.kind === 'people') {return { onDragStart(event: DragEvent) {event.preventDefault()} }}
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

async function moveTo(path: string, folder: Node, { perform, notify, me }: Workspace) {
  const name = path.split('/').at(-1) ?? ''
  const to = folder.path + '/' + name
  if (parentOf(path) === folder.path || path === folder.path) {return}
  const moved = await perform(async () => {
    await change('move', path, { to })
    follow(path, to, me)
  })
  if (!moved) {return}
  notify('Moved “' + name + '” to ' + (folder.name === '/' ? '/' : '“' + folder.name + '”') + '.', async () => {
    const answer = await change('move', to, { to: path })
    follow(to, path, me)
    return answer
  })
}

function isOpen(path: string, me: string) {
  const current = pathOf(location.hash, me)
  return current === path || current.startsWith(path + '/')
}

/** Keeps the page on an item, or inside a folder, whose path changes. */
function follow(from: string, to: string, me: string) {
  if (isOpen(from, me)) {open(to + pathOf(location.hash, me).slice(from.length), me)}
}

export async function uploadAll(files: Array<File>, folder: Node, { perform, notify }: Workspace) {
  for (const file of files) {
    // One at a time: each may be as large as the server accepts.
    if (!await perform(() => upload('file', folder.path, file))) {return}
  }
  if (files.length) {notify(files.length === 1 ? 'Added “' + files[0].name + '”.' : 'Added ' + files.length + ' files.')}
}

/** A name typed right where the item is. Enter or clicking elsewhere saves it, Escape does not. */
function NameField({ label, initial = '', suggestion = '', extension, save, cancel }: {
  label: string
  initial?: string
  /** The gray name that is used when nothing is typed. */
  suggestion?: string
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
    <input ref={input} aria-label={label} autoFocus maxLength={100} autoComplete="off" spellCheck={false} placeholder={suggestion} value={title}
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
  const { perform, me } = useWorkspace()
  const names = new Set(folder.children?.map(child => child.name.toLowerCase()))
  const suggested = freeName(fileName(kind, 'New ' + kindNames[kind].toLowerCase()), name => names.has(name.toLowerCase()))
  const { stem, extension } = splitName(suggested)
  return <span className="naming"><KindIcon kind={kind} />
    <NameField label={'Name of the new ' + kindNames[kind].toLowerCase()} suggestion={stem} extension={extension} cancel={close} save={async (title, entered) => {
      const path = folder.path + '/' + fileName(kind, title)
      const done = await perform(() => change('create', path, { folder: kind === 'folder' }))
      if (done) {close()}
      if (done && entered) {open(path, me)}
      return done
    }} />
  </span>
}

/** The People file has a fixed name, so nobody has to type one. */
export async function createPeople(folder: Node, { perform, me }: Workspace) {
  const path = folder.path + '/' + peopleFile
  if (await perform(() => change('create', path, {}))) {open(path, me)}
}

export function KindButtons({ folder, choose, hints = false }: { folder: Node; choose: (kind: CreatableKind) => void; hints?: boolean }) {
  const { me } = useWorkspace()
  // Sharing the root folder would share everything, so only folders inside it get a People file.
  const mayShare = ownerOf(folder.path) === me && folder.name !== '/' && !folder.children?.some(child => child.kind === 'people')
  return creatable.filter(({ kind }) => kind !== 'people' || mayShare).map(({ kind, extension, hint }) =>
    <button type="button" key={kind} title={hints ? undefined : hint} onClick={() => choose(kind)}>
      <KindIcon kind={kind} />
      {hints ? <span><strong>{kindNames[kind]}</strong><small>{hint}</small></span> : kindNames[kind]}
      <code>{extension}</code>
    </button>)
}

/** Choosing a type gives a field for the name, to show among the items of the folder. */
export function useCreate(folder: Node) {
  const workspace = useWorkspace()
  const [naming, setNaming] = useState<{ kind: CreatableKind; id: number }>()
  return {
    choose: (kind: CreatableKind) => {
      if (kind === 'people') {void createPeople(folder, workspace)}
      else {setNaming({ kind, id: Date.now() })}
    },
    // Another field may have replaced this one by the time the first is saved.
    field: naming && <NewName key={naming.id} folder={folder} kind={naming.kind} close={() => setNaming(now => now === naming ? undefined : now)} />,
  }
}

export function NewItem({ folder, choose, compact = false }: { folder: Node; choose: (kind: CreatableKind) => void; compact?: boolean }) {
  const place = folder.name === '/' ? 'the root folder' : folder.name
  return <Menu label="New item" className={compact ? 'quiet square' : 'primary'} trigger={<><Icon name="plus" />{compact ? <span className="hidden">New item in {place}</span> : 'New'}</>}>
    <KindButtons folder={folder} choose={choose} />
  </Menu>
}

export function RenameField({ node, close }: { node: Node; close: () => void }) {
  const { perform, me } = useWorkspace()
  const { stem, extension } = splitName(node.name)
  return <NameField label={'New name for ' + node.name} initial={stem} extension={extension} cancel={close} save={async title => {
    const name = node.kind === 'folder' ? portableFolderName(title) : portableName(title, extension)
    const to = parentOf(node.path) + '/' + name
    const done = to === node.path || await perform(async () => {
      await change('move', node.path, { to })
      follow(node.path, to, me)
    })
    if (done) {close()}
    return done
  }} />
}

function MoveDialog({ node, close }: { node: Node; close: () => void }) {
  const workspace = useWorkspace()
  const group = useId()
  const [target, setTarget] = useState<string>()
  const owner = ownerOf(node.path)
  const folders = [workspace.root, ...flatten(workspace.root)].filter(folder => folder.kind === 'folder' && folder.access === 'edit' &&
    ownerOf(folder.path) === owner && folder.path !== node.path && !folder.path.startsWith(node.path + '/') && folder.path !== parentOf(node.path))
  return <Dialog title={<>Move “{node.name}”</>} close={close}>
    <form onSubmit={event => {
      event.preventDefault()
      const folder = folders.find(entry => entry.path === target)
      if (!folder) {return}
      close()
      void moveTo(node.path, folder, workspace)
    }}>
      {folders.length ? <fieldset className="choices">
        <legend>Choose a folder</legend>
        {folders.map(folder => <label key={folder.path}>
          <input type="radio" name={group} checked={target === folder.path} onChange={() => setTarget(folder.path)} />
          <KindIcon kind="folder" />{'/' + folder.path.split('/').slice(1).join('/')}
        </label>)}
      </fieldset> : <p>There is no other folder to move it to. Create one first.</p>}
      <p className="hint">People who can open the new folder can open this item too, unless its People file says otherwise.</p>
      <div className="actions"><button type="submit" className="primary" disabled={!target}>Move</button></div>
    </form>
  </Dialog>
}

export function ItemMenu({ node, rename }: { node: Node; rename: () => void }) {
  const workspace = useWorkspace()
  const { perform, notify, me } = workspace
  const [moving, setMoving] = useState(false)
  const editable = mayManage(node, workspace)
  const downloadable = node.kind !== 'folder' && node.kind !== 'chat' && node.kind !== 'people'
  const people = node.kind === 'people'
  if (!downloadable && !editable) {return null}

  async function remove() {
    let undo = ''
    const done = await perform(async () => {
      ({ undo } = await change('delete', node.path, {}))
      if (isOpen(node.path, me)) {open(parentOf(node.path), me)}
    })
    if (!done) {return}
    notify(people ? 'Stopped sharing this folder.' : 'Deleted “' + node.name + '”.', () => change('restore', node.path, { id: undo }))
  }

  return <>
    <Menu rightClick label={'Actions for ' + node.name}>
      {downloadable && <button type="button" onClick={() => {void perform(() => download(node.path))}}>Download</button>}
      {editable && !people && <button type="button" onClick={rename}>Rename</button>}
      {editable && !people && <button type="button" onClick={() => setMoving(true)}>Move…</button>}
      {editable && <button type="button" className="danger" onClick={() => {void remove()}}>{people ? 'Stop sharing' : 'Delete'}</button>}
    </Menu>
    {moving && <MoveDialog node={node} close={() => setMoving(false)} />}
  </>
}
