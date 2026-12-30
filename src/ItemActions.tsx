import { useLayoutEffect, useRef, useState } from 'react'
import { childPath, parentPath } from './domain/page-folder'
import { WorkspaceIcon } from './WorkspaceIcon'
import { errorMessage } from './workspace-ui-error'
import type { PageCommands } from './Pages'

export interface Destination { projectId?: string; folder?: string }
export type Item = Destination & (
  | { kind: 'folder'; folder: string }
  | { kind: 'list' | 'page'; id: string; name: string }
)
export type Editor = Item | { kind: 'new'; destination?: Destination }
export type Organize = (target: Editor) => void
export type Folders = ReadonlyMap<string | undefined, ReadonlySet<string>>

function nameOf(item: Item) {
  return item.kind === 'folder' ? item.folder.split('/').at(-1) ?? '' : item.name
}

export function Actions({ item, organize }: { item: Item; organize?: Organize }) {
  if (!organize) {return null}
  const label = 'Actions for ' + nameOf(item)
  return <button type="button" className="item-actions" aria-label={label} title={label} aria-haspopup="dialog"
    onClick={() => organize(item)}><WorkspaceIcon name="more" /></button>
}

export function FolderPicker({ folders, projectId, folder, exclude }: Destination & { folders: Folders; exclude?: string }) {
  const [selection, setSelection] = useState(folder ?? '')
  const paths = Array.from(folders.get(projectId) ?? []).filter(path =>
    !exclude || (path !== exclude && !path.startsWith(exclude + '/')))
  if (!paths.length) {return null}
  return <div className="folder-picker">
    <label>Folder
      <select name="folder" value={selection} onChange={event => setSelection(event.target.value)}>
        <option value="">Top level</option>
        {paths.sort((a,b) => a.localeCompare(b)).map(path =>
          <option key={path} value={path}>{path.split('/').join(' / ')}</option>)}
      </select>
    </label>
    {selection.includes('/') && <small>{selection.split('/').join(' / ')}</small>}
  </div>
}

export function folderName(parent: string | undefined, value: string) {
  if (!value || value.includes('/') || value === '.' || value === '..') {
    throw new Error('Enter one folder name without slashes.')
  }
  return childPath(parent, value)
}

export function ItemActions({ item, organize, close, commands, folders, removed }: {
  item: Item
  organize: Organize
  close: () => void
  commands: PageCommands
  folders: Folders
  removed: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [mode, setMode] = useState<'menu' | 'rename' | 'move' | 'remove'>('menu')
  const [error, setError] = useState('')
  const name = nameOf(item)
  const parent = item.kind === 'folder' ? parentPath(item.folder) : item.folder
  const remove = item.kind === 'folder' ? 'Remove folder' : 'Delete ' + item.kind
  useLayoutEffect(() => {dialog.current?.showModal()}, [])
  useLayoutEffect(() => {
    const form = dialog.current?.querySelector('form')
    form?.querySelector('input')?.select()
    form?.querySelector('select')?.focus()
    if (mode === 'remove') {form?.querySelector('button')?.focus()}
  }, [mode])
  function save(data: FormData) {
    try {
      const next = String(data.get('name') ?? '').trim()
      const folder = String(data.get('folder') ?? '') || undefined
      if (mode === 'remove') {
        if (item.kind === 'folder') {commands.changeFolder(item.projectId, item.folder)}
        else if (item.kind === 'list') {commands.deleteTaskList(item.id)}
        else {commands.deleteKnowledgeDocument(item.id)}
        removed()
      } else if (mode === 'rename') {
        if (item.kind === 'folder') {commands.changeFolder(item.projectId, item.folder, folderName(parent, next))}
        else if (item.kind === 'list') {commands.renameTaskList(item.id, next)}
        else {commands.renameKnowledgeDocument(item.id, next)}
      } else if (item.kind === 'folder') {
        commands.changeFolder(item.projectId, item.folder, childPath(folder, name))
      } else {
        commands.movePage(item.kind, item.id, folder)
      }
      close()
    } catch (error_) {setError(errorMessage(error_))}
  }
  const movable = !!parent || Array.from(folders.get(item.projectId) ?? []).some(path =>
    item.kind !== 'folder' || (path !== item.folder && !path.startsWith(item.folder + '/')))
  return <dialog className="workspace-setup new-item organizer" ref={dialog} aria-label={'Actions for ' + name} onClose={close}>
    <div className="settings-heading">
      <h2>{name}</h2>
      <button type="button" aria-label="Close" onClick={close}><WorkspaceIcon name="close" /></button>
    </div>
    {mode === 'menu' ? <div className="organize-menu">
      {item.kind === 'folder' && <button type="button" onClick={() => organize({ kind: 'new', destination: item })}>
        <WorkspaceIcon name="plus" />New item here</button>}
      <button type="button" onClick={() => setMode('rename')}><WorkspaceIcon name="pencil" />Rename</button>
      {movable && <button type="button" onClick={() => setMode('move')}><WorkspaceIcon name="folder" />Move to…</button>}
      <button type="button" className="remove-item" onClick={() => setMode('remove')}><WorkspaceIcon name="trash" />{remove}</button>
    </div> : <form onSubmit={event => {event.preventDefault(); save(new FormData(event.currentTarget))}}>
      {mode === 'rename' && <input name="name" required aria-label="New name" defaultValue={name} />}
      {mode === 'move' && <FolderPicker folders={folders} projectId={item.projectId} folder={parent}
        exclude={item.kind === 'folder' ? item.folder : undefined} />}
      {mode === 'remove' && <p>{item.kind === 'list' ? 'Tasks will stay in the project without a list.'
        : item.kind === 'folder' ? 'All items and subfolders will move up one level.' : 'The page and its contents will be deleted.'}</p>}
      {error && <p role="alert">{error}</p>}
      <div className="organize-confirm">
        <button type="button" onClick={close}>Cancel</button>
        <button type="submit" className={mode === 'remove' ? 'remove-item' : undefined}>
          {mode === 'remove' ? remove : mode === 'move' ? 'Move' : 'Save'}
        </button>
      </div>
    </form>}
  </dialog>
}
