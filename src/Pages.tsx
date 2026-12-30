import { useRef, useState } from 'react'
import { ItemPopover } from './ItemPopover'
import type { PopoverProps } from './ItemPopover'
import type { WorkspaceCommands } from './application/workspace-commands'
import type { WorkspaceState } from './domain/workspace'
import { errorMessage } from './workspace-ui-error'
import { Actions, FolderPicker, folderName } from './ItemActions'
import type { Folders, Destination, Organize } from './ItemActions'
import { pagePath } from './PageTree'
import { useFragment } from './WorkspaceSectionNavigation'
import { WorkspaceIcon } from './WorkspaceIcon'
import type { Session } from './team-api'
import type { TreeFile } from './Files'
import { addFile, download } from './file-store'

export type PageCommands = Pick<WorkspaceCommands, 'addProject' | 'renameProject' | 'addKnowledgeDocument' | 'renameKnowledgeDocument' |
  'changeKnowledgeDocumentContent' | 'changeKnowledgeDocumentProject' | 'deleteKnowledgeDocument' | 'movePage' | 'addTaskList' |
  'deleteTaskList' | 'renameTaskList' | 'addFolder' | 'changeFolder'>

interface DirectoryProps {
  state: WorkspaceState
  commands: PageCommands
  select: (projectId: string, listId?: string) => void
}

const types = [
  ['project', 'board', 'Project'],
  ['folder', 'folder', 'Folder'],
  ['list', 'list', 'List'],
  ['note', 'pencil', 'Note'],
  ['doc', 'page', 'Document'],
  ['file', 'upload', 'File'],
] as const

export function NewItem({ share, anchor, state, commands, select, projectId, listFolder, destination, folders, close, createdProject }: DirectoryProps & PopoverProps & {
  projectId?: string
  listFolder?: string
  destination?: Destination
  folders: Folders
  share: () => void
  createdProject: () => void
}) {
  const [kind, setKind] = useState<typeof types[number][0]>()
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)
  const projects = state.projects.filter(project => !project.archivedAt)
  const active = useFragment()
  const page = state.knowledgeDocuments?.find(item => pagePath(item.id) === active)
  const parent = destination ? destination.projectId : page ? page.projectId : active === 'workspace-content' || !active ? projectId : undefined
  const [location, setLocation] = useState(parent ?? '')
  const selected = kind === 'project' ? undefined : location || (kind === 'list' ? projects[0]?.id : undefined)
  const defaultFolder = destination ? destination.folder : page ? page.folder : parent ? listFolder : undefined
  const folder = selected === parent ? defaultFolder : undefined
  const back = () => {setKind(undefined); setError('')}
  const label = kind === 'folder' ? 'Folder name' : kind === 'project' ? 'Project name' : kind === 'list' ? 'List name' : 'Page title'
  const typeName = types.find(([id]) => id === kind)?.[2]
  return <ItemPopover anchor={anchor} close={close} label="New item" title={typeName ? 'New ' + typeName.toLowerCase() : 'New item'}
    back={kind ? back : undefined}>
    {!kind ? <div className="item-choices">
      {types.map(([id, icon, name]) => <button key={id} type="button" onClick={() => setKind(id)}>
        <WorkspaceIcon name={icon} />{name}</button>)}
      {!destination?.projectId && <button type="button" className="separated" onClick={share}>
        <WorkspaceIcon name="teamFolder" />Shared folder</button>}
      {!destination && <button type="button" onClick={() => {close(); window.location.hash = 'workspace-team'}}>
        <WorkspaceIcon name="people" />Join team</button>}
    </div> :
    <form onSubmit={event => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      const title = String(data.get('name')).trim()
      const project = String(data.get('project') ?? '')
      const path = String(data.get('folder') ?? '') || undefined
      if (kind === 'file') {
        const batch = data.getAll('files')
        setUploading(true)
        void (async () => {
          try {
            for (const file of batch) {
              if (typeof file !== 'string' && file.name) {
                const id = await addFile(file)
                if (path || project) {commands.movePage('file', id, path, project || undefined)}
              }
            }
            window.location.hash = 'workspace-pages'
            close()
          } catch {setError('Could not save all files. Check available storage.')}
          finally {setUploading(false)}
        })()
        return
      }
      if (!title) {setError('Enter a name.'); return}
      try {
        if (kind === 'project') {
          commands.addProject(title, path)
          createdProject()
        } else if (kind === 'folder') {
          commands.addFolder(project || undefined, folderName(path, title))
          window.location.hash = 'workspace-pages'
        } else if (kind === 'list') {
          const list = commands.addTaskList(project, title, path)
          select(project, list.id)
        } else {
          const page = commands.addKnowledgeDocument(title, { kind, folder: path, content: '', projectId: project || undefined })
          window.location.hash = pagePath(page.id)
        }
        close()
      } catch (error_) {setError(errorMessage(error_))}
    }}>
      {kind === 'file' ? <input type="file" name="files" required multiple aria-label="Choose local files" />
        : <input name="name" required aria-label={label} placeholder={label} autoComplete="off" />}
      {kind !== 'project' && <select key={kind === 'list' ? 'list' : 'page'} name="project" aria-label="Location"
        required={kind === 'list'} value={selected ?? ''} onChange={event => setLocation(event.target.value)}>
        {kind !== 'list' && <option value="">/</option>}
        {projects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>}
      <FolderPicker key={selected ?? ''} folders={folders} projectId={selected} folder={folder} />
      {error && <p role="alert">{error}</p>}
      {kind === 'list' && !projects.length ? <p>Create a project first to hold this list.</p>
        : <button type="submit" disabled={uploading}>{kind === 'file' ? 'Upload files' : kind === 'project' ? 'Add project' : kind === 'folder' ? 'Create folder' : kind === 'list' ? 'Create list' : kind === 'note' ? 'Create note' : 'Create document'}</button>}
    </form>}
  </ItemPopover>
}

export function Pages({ teams, teamPlaces, state, commands, select, organize, children, files, openFile, fileError }: DirectoryProps & {
  teams: Array<Session>
  teamPlaces?: WorkspaceState['teamPlaces']
  organize: Organize; children: React.ReactNode; files: Array<TreeFile>; openFile: (file: TreeFile) => void; fileError: string
}) {
  const active = useFragment()
  const [query, search] = useState('')
  const [error, setError] = useState('')
  const body = useRef<HTMLTextAreaElement>(null)
  if (!active.startsWith('workspace-pages')) {return null}
  const pages = state.knowledgeDocuments ?? []
  const current = pages.find(page => pagePath(page.id) === active)
  const projects = state.projects.filter(item => !item.archivedAt)
  const names = new Map(state.projects.map(item => [item.id, item.name]))
  const items = [...projects, ...pages, ...(state.lists ?? []).filter(list => projects.some(item => item.id === list.projectId))]
  const matches = query.trim() ? items.filter(item => {
    const text = 'title' in item ? item.title + ' ' + item.content : item.name
    return [text, 'folder' in item ? item.folder : ''].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  }) : []
  const matchingTeams = teams.filter(team => team.name.toLowerCase().includes(query.trim().toLowerCase()))
  const matchingFiles = query.trim() ? files.filter(file =>
    [file.name, file.folder].join(' ').toLowerCase().includes(query.trim().toLowerCase())) : []
  function edit(action: () => void) {
    try {action(); setError('')} catch {setError('Could not save this change. Check available storage and try again.')}
  }
  const options = projects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)
  return <main id="workspace-pages" className="hub" aria-label="Root folder" tabIndex={-1}
    onDragOver={event => {if (!current) {event.preventDefault()}}}
    onDrop={event => {
      if (current) {return}
      event.preventDefault()
      search('')
      for (const file of Array.from(event.dataTransfer.files)) {
        void addFile(file).catch(() => setError('Could not save ' + file.name))
      }
    }}>
    <div className="hub-inner">
      <header>
        {current ? <a href="#workspace-pages">‹ /</a> : <h2>/</h2>}
        <button className="primary" type="button" aria-haspopup="dialog" onClick={event => {search(''); organize({ kind: 'new' }, event.currentTarget)}}><WorkspaceIcon name="plus" />New item</button>
      </header>
      {error && <p role="alert">{error}</p>}
      {fileError && <p role="alert">{fileError}</p>}
      {current ? <div className="page-paper" key={current.id}>
        <div className="hub-row">
          <span>{current.kind === 'doc' ? 'Document' : 'Note'}</span>
          <select aria-label="Page project" value={current.projectId ?? ''}
            onChange={event => edit(() => commands.changeKnowledgeDocumentProject(current.id, event.target.value || null))}>
            <option value="">/</option>{options}
          </select>
          <button type="button" onClick={() => download(new Blob([current.content], { type: 'text/plain' }), current.title + '.txt')}>
            <WorkspaceIcon name="download" />Export
          </button>
          <button type="button" aria-label="Delete page" onClick={() => {
            if (window.confirm('Delete “' + current.title + '” and its contents?')) {
              edit(() => {commands.deleteKnowledgeDocument(current.id); window.location.hash = 'workspace-pages'})
            }
          }}><WorkspaceIcon name="trash" /></button>
        </div>
        <button type="button" className="folder-location" aria-haspopup="dialog" onClick={event => organize({kind: 'page', id: current.id, name: current.title, projectId: current.projectId, folder: current.folder}, event.currentTarget)}>
          <WorkspaceIcon name="folder" />{current.folder?.split('/').join(' / ') ?? '/'}<WorkspaceIcon name="more" />
        </button>
        <input key={current.title} className="page-title" aria-label="Page title" defaultValue={current.title}
          onKeyDown={event => {if (event.key === 'Enter') {body.current?.focus()}}}
          onBlur={event => {
            const title = event.target.value.trim()
            event.target.value = title || current.title
            if (title && title !== current.title) {edit(() => commands.renameKnowledgeDocument(current.id, title))}
          }} />
        <textarea ref={body} aria-label="Page content" placeholder={current.kind === 'note' ? 'Capture a thought…' : 'Start writing…'}
          defaultValue={current.content} onChange={event => edit(() => commands.changeKnowledgeDocumentContent(current.id, event.target.value))} />
        <small>{current.content.trim() ? current.content.trim().split(/\s+/).length : 0} words · Saved on this device</small>
      </div> : <>
        <input type="search" aria-label="Search folders and items" placeholder="Search items…" value={query} onChange={event => search(event.target.value)} />
        {!query.trim() ? <div className="root-directory">
          {children}
          {!teams.length && !items.length && !state.folders?.length && !files.length && <p>Create an item or drop files here.</p>}
        </div> : <>
        <ul className="hub-list">{matches.map(item => {
          if (!('title' in item) && !('projectId' in item)) {
            return <li key={'project-' + item.id}><WorkspaceIcon name="folder" />
              <div className="grow"><button type="button" className="link" onClick={() => select(item.id)}>{item.name}</button>
                <small>Project</small></div></li>
          }
          const isList = 'name' in item
          const key = (isList ? 'list-' : 'page-') + item.id
          const title = isList ? item.name : item.title
          return <li key={key}>
            <WorkspaceIcon name={isList ? 'list' : item.kind === 'doc' ? 'page' : 'pencil'} />
            <div className="grow">{isList ? <button type="button" className="link" onClick={() => select(item.projectId, item.id)}>{title}</button>
              : <a href={'#' + pagePath(item.id)}>{title}</a>}
              <small>{[names.get(item.projectId ?? '') ?? '/', item.folder].filter(Boolean).join(' / ')}</small>
            </div>
            <Actions organize={organize} item={{ kind: isList ? 'list' : 'page', id: item.id, name: title, projectId: item.projectId, folder: item.folder }} />
          </li>
        })}
        {matchingTeams.map(team => <li key={'team-' + team.id}><WorkspaceIcon name="teamFolder" />
          <div className="grow"><a href={'#workspace-team/' + team.id + '/'}>{team.name}</a>
            <small>{team.owner ? 'Shared folder' : 'Team'} · {teamPlaces?.find(item => item.id === team.id)?.folder ?? '/'}</small></div>
        </li>)}
        {matchingFiles.map(file => <li key={'file-' + file.id}><WorkspaceIcon name="clip" />
          <button type="button" className="link" onClick={() => openFile(file)}>{file.name}</button>
        </li>)}</ul>
        {!matchingTeams.length && !matchingFiles.length && !matches.length && <p>No matching items.</p>}
        </>}
      </>}
    </div>
  </main>
}
