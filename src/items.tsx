import { useId, useState } from 'react'
import type { DragEvent } from 'react'
import { extensions, kindOf, peopleFile, portableFolderName, portableName, splitName, validName } from '../shared/file-kinds.mjs'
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

export function dragSource(node: Node) {
  return {
    draggable: node.access === 'edit' && node.kind !== 'people',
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

function CreateDialog({ folder, kind, close }: { folder: Node; kind: CreatableKind; close: () => void }) {
  const { perform, me } = useWorkspace()
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const extension = creatable.find(entry => entry.kind === kind)?.extension
  return <Dialog title={'New ' + kindNames[kind].toLowerCase()} close={close}>
    <form onSubmit={event => {
      event.preventDefault()
      setBusy(true)
      const path = folder.path + '/' + fileName(kind, title)
      void perform(() => change('create', path, { folder: kind === 'folder' })).then(done => {
        setBusy(false)
        if (!done) {return}
        close()
        open(path, me)
      })
    }}>
      <label>Name
        <span className="name-input">
          <input required value={title} maxLength={100} autoComplete="off" onChange={event => setTitle(event.target.value)} />
          {extension && <span>{extension}</span>}
        </span>
      </label>
      <p className="hint">In {folder.name === '/' ? 'the root folder' : folder.name}</p>
      <div className="actions"><button type="submit" className="primary" disabled={busy || !title.trim()}>Create</button></div>
    </form>
  </Dialog>
}

/** The People file has a fixed name, so it needs no dialog. */
export async function createPeople(folder: Node, { perform, me }: Workspace) {
  const path = folder.path + '/' + peopleFile
  if (await perform(() => change('create', path, {}))) {open(path, me)}
}

export function KindButtons({ folder, choose }: { folder: Node; choose: (kind: CreatableKind) => void }) {
  const { me } = useWorkspace()
  // Sharing the root folder would share everything, so the app only offers it for folders inside.
  const mayShare = ownerOf(folder.path) === me && folder.name !== '/' && !folder.children?.some(child => child.kind === 'people')
  return creatable.filter(({ kind }) => kind !== 'people' || mayShare).map(({ kind, extension, hint }) =>
    <button type="button" key={kind} onClick={() => choose(kind)}>
      <KindIcon kind={kind} />
      <span><strong>{kindNames[kind]}</strong><small>{hint}</small></span>
      <code>{extension}</code>
    </button>)
}

export function useCreate(folder: Node) {
  const workspace = useWorkspace()
  const [kind, setKind] = useState<CreatableKind>()
  return {
    choose: (next: CreatableKind) => {
      if (next === 'people') {void createPeople(folder, workspace)}
      else {setKind(next)}
    },
    dialog: kind && <CreateDialog folder={folder} kind={kind} close={() => setKind(undefined)} />,
  }
}

export function NewItem({ folder, compact = false }: { folder: Node; compact?: boolean }) {
  const { choose, dialog } = useCreate(folder)
  return <>
    <Menu label="New item" className={compact ? 'quiet square' : 'primary'} trigger={compact ? <><Icon name="plus" /><span className="hidden">New item in the root folder</span></> : <><Icon name="plus" />New</>}>
      <KindButtons folder={folder} choose={choose} />
    </Menu>
    {dialog}
  </>
}

function RenameDialog({ node, close }: { node: Node; close: () => void }) {
  const { perform, me } = useWorkspace()
  const { stem, extension } = splitName(node.name)
  const [title, setTitle] = useState(stem)
  const [error, setError] = useState<string>()
  return <Dialog title="Rename" close={close}>
    <form onSubmit={event => {
      event.preventDefault()
      const name = node.kind === 'folder' ? portableFolderName(title) : portableName(title, extension)
      if (!validName(name) || (node.kind === 'file' && kindOf(name) !== 'file')) {
        setError('Choose a name that does not end in ' + Object.values(extensions).join(', ') + '.')
        return
      }
      const to = parentOf(node.path) + '/' + name
      if (to === node.path) {close(); return}
      void perform(async () => {
        await change('move', node.path, { to })
        follow(node.path, to, me)
      }).then(done => {if (done) {close()}})
    }}>
      <label>Name
        <span className="name-input">
          <input required value={title} maxLength={100} autoComplete="off" onFocus={event => event.target.select()}
            onChange={event => setTitle(event.target.value)} />
          {extension && <span>{extension}</span>}
        </span>
      </label>
      {error && <p role="alert" className="hint">{error}</p>}
      <div className="actions"><button type="submit" className="primary" disabled={!title.trim()}>Rename</button></div>
    </form>
  </Dialog>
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

export function ItemMenu({ node }: { node: Node }) {
  const { perform, notify, me } = useWorkspace()
  const [dialog, setDialog] = useState<'rename' | 'move'>()
  const editable = node.access === 'edit'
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
    <Menu label={'Actions for ' + node.name}>
      {downloadable && <button type="button" onClick={() => {void perform(() => download(node.path))}}>Download</button>}
      {editable && !people && <button type="button" onClick={() => setDialog('rename')}>Rename…</button>}
      {editable && !people && <button type="button" onClick={() => setDialog('move')}>Move…</button>}
      {editable && <button type="button" className="danger" onClick={() => {void remove()}}>{people ? 'Stop sharing' : 'Delete'}</button>}
    </Menu>
    {dialog === 'rename' && <RenameDialog node={node} close={() => setDialog(undefined)} />}
    {dialog === 'move' && <MoveDialog node={node} close={() => setDialog(undefined)} />}
  </>
}
