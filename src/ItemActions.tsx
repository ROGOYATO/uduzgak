import { useState } from 'react'
import { ItemPopover } from './ItemPopover'
import type { PopoverProps } from './ItemPopover'
import { childPath, parentPath } from './domain/page-folder'
import { WorkspaceIcon } from './WorkspaceIcon'
import { errorMessage } from './workspace-ui-error'
import type { PageCommands } from './Pages'

export interface Destination { projectId?: string; folder?: string }
export type Item = Destination & (
  | { kind: 'folder'; folder: string }
  | { kind: 'list' | 'page' | 'project'; id: string; name: string }
  | { kind: 'team'; id: string; name: string; placeId: string }
)
type Target = Item | { kind: 'people'; folder?: string } | { kind: 'shared'; parent?: string; folder?: string } | { kind: 'new'; destination?: Destination }
export interface Editor { target: Target; anchor: HTMLButtonElement }
export type Organize = (target: Target, anchor: HTMLButtonElement) => void
export type Folders = ReadonlyMap<string | undefined, ReadonlySet<string>>

function nameOf(item: Item) {
  return item.kind === 'folder' ? item.folder.split('/').at(-1) ?? '' : item.name
}

export function Actions({ item, organize }: { item: Item; organize?: Organize }) {
  if (!organize) {return null}
  const label = (item.kind === 'project' ? 'List menu for ' : 'Actions for ') + nameOf(item)
  return <button type="button" className={item.kind === 'project' ? 'project-menu-toggle' : 'item-actions'} aria-label={label} title={label} aria-haspopup="dialog"
    onClick={event => organize(item, event.currentTarget)}><WorkspaceIcon name="more" /></button>
}

export function FolderPicker({ folders, projectId, folder, exclude }: Destination & { folders: Folders; exclude?: string }) {
  const [selection, setSelection] = useState(folder ?? '')
  const paths = Array.from(folders.get(projectId) ?? []).filter(path =>
    !exclude || (path !== exclude && !path.startsWith(exclude + '/')))
  if (!paths.length) {return null}
  return <div className="folder-picker">
    <label>Folder
      <select name="folder" value={selection} onChange={event => setSelection(event.target.value)}>
        <option value="">/</option>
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

export function ItemActions({ item, anchor, organize, close, commands, folders, removed, manage }: PopoverProps & {
  item: Item
  organize: Organize
  manage: (id: string) => void
  commands: PageCommands
  folders: Folders
  removed: () => void
}) {
  const [mode, setMode] = useState<'menu' | 'rename' | 'move' | 'remove'>('menu')
  const [error, setError] = useState('')
  const name = nameOf(item)
  const parent = item.kind === 'folder' ? parentPath(item.folder) : item.folder
  const remove = item.kind === 'folder' ? 'Remove folder' : item.kind === 'project' ? 'Delete list' : item.kind === 'list' ? 'Delete section' : 'Delete page'
  function save(data: FormData) {
    try {
      const next = String(data.get('name') ?? '').trim()
      const folder = String(data.get('folder') ?? '') || undefined
      if (mode === 'remove') {
        if (item.kind === 'folder') {commands.changeFolder(item.projectId, item.folder)}
        else if (item.kind === 'project') {commands.deleteProject(item.id)}
        else if (item.kind === 'list') {commands.deleteTaskList(item.id)}
        else if (item.kind === 'page') {commands.deleteKnowledgeDocument(item.id)}
        removed()
      } else if (mode === 'rename') {
        if (item.kind === 'folder') {commands.changeFolder(item.projectId, item.folder, folderName(parent, next))}
        else if (item.kind === 'list') {commands.renameTaskList(item.id, next)}
        else if (item.kind === 'project') {commands.renameProject(item.id, next)}
        else if (item.kind === 'page') {commands.renameKnowledgeDocument(item.id, next)}
      } else if (item.kind === 'folder') {
        commands.changeFolder(item.projectId, item.folder, childPath(folder, name))
      } else {
        commands.movePage(item.kind, item.kind === 'team' ? item.placeId : item.id, folder)
      }
      close()
    } catch (error_) {setError(errorMessage(error_))}
  }
  const movable = !!parent || Array.from(folders.get(item.projectId) ?? []).some(path =>
    item.kind !== 'folder' || (path !== item.folder && !path.startsWith(item.folder + '/')))
  const label = (item.kind === 'project' ? 'List menu for ' : 'Actions for ') + name
  function back() {setMode('menu'); setError('')}
  return <ItemPopover anchor={anchor} close={close} label={label} title={name} back={mode === 'menu' ? undefined : back}>
    {mode === 'menu' ? <div className="item-choices">
      {item.kind === 'folder' && !item.projectId && <button type="button" onClick={() =>
        organize({ kind: 'new', destination: item }, anchor)}>
        <WorkspaceIcon name="plus" />New item here</button>}
      {item.kind === 'folder' && !item.projectId && <button type="button" onClick={() =>
        organize({ kind: 'shared', folder: item.folder }, anchor)}><WorkspaceIcon name="teamFolder" />New shared folder</button>}
      {item.kind === 'folder' && !item.projectId && <button type="button" onClick={() =>
        organize({ kind: 'people', folder: item.folder }, anchor)}><WorkspaceIcon name="people" />Add People</button>}
      {item.kind === 'team' ? <button type="button" onClick={() => {close(); window.location.hash = 'workspace-team/' + item.id + '/people'}}>
        <WorkspaceIcon name="people" />People</button> :
        <button type="button" onClick={() => setMode('rename')}><WorkspaceIcon name="pencil" />Rename</button>}
      {movable && <button type="button" onClick={() => setMode('move')}><WorkspaceIcon name="folder" />Move to…</button>}
      {item.kind === 'project' && <button type="button" className="separated" onClick={() => {close(); manage(item.id)}}>
        <WorkspaceIcon name="settings" />Manage list</button>}
      {item.kind !== 'team' && <button type="button" className="separated remove-item" onClick={() => setMode('remove')}><WorkspaceIcon name="trash" />{remove}</button>}
    </div> : <form onSubmit={event => {event.preventDefault(); save(new FormData(event.currentTarget))}}>
      {mode === 'rename' && <input name="name" required aria-label="New name" defaultValue={name} />}
      {mode === 'move' && item.kind === 'team' && <p>Only the shortcut moves. This folder stays private.</p>}
      {mode === 'move' && <FolderPicker folders={folders} projectId={item.projectId} folder={parent}
        exclude={item.kind === 'folder' ? item.folder : undefined} />}
      {mode === 'remove' && <p>{item.kind === 'project' ? 'This list and all its tasks will be deleted.'
        : item.kind === 'list' ? 'Tasks will stay in the list outside this section.'
        : item.kind === 'folder' ? 'All items and subfolders will move up one level.' : 'The page and its contents will be deleted.'}</p>}
      {error && <p role="alert">{error}</p>}
      <div className="organize-confirm">
        <button type="button" onClick={() => {close(); anchor.focus({ preventScroll: true })}}>Cancel</button>
        <button type="submit" className={mode === 'remove' ? 'remove-item' : undefined}>
          {mode === 'remove' ? remove : mode === 'move' ? 'Move' : 'Save'}
        </button>
      </div>
    </form>}
  </ItemPopover>
}
