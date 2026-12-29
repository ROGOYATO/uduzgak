import { useLayoutEffect, useRef, useState } from 'react'
import type { WorkspaceCommands } from './application/workspace-commands'
import type { WorkspaceState } from './domain/workspace'
import { errorMessage } from './workspace-ui-error'
import { validFolder } from './domain/page-folder'
import { pagePath } from './PageTree'
import { useFragment } from './WorkspaceSectionNavigation'
import { WorkspaceIcon } from './WorkspaceIcon'
import { download } from './file-store'

export type PageCommands = Pick<WorkspaceCommands, 'addProject' | 'addKnowledgeDocument' | 'renameKnowledgeDocument' |
  'changeKnowledgeDocumentContent' | 'changeKnowledgeDocumentProject' | 'deleteKnowledgeDocument' | 'movePage' | 'addTaskList'>

function FolderInput({ value, save }: { value?: string; save: (folder?: string) => void }) {
  return <form className="folder-input" onSubmit={event => {
    event.preventDefault()
    const input = event.currentTarget.querySelector('input')
    if (!input) {return}
    const next = input.value.split('/').map(part => part.trim()).join('/') || undefined
    if (!validFolder(next)) {
      input.setCustomValidity('Enter up to six non-empty folder names separated by /')
      input.reportValidity()
      return
    }
    save(next)
    input.value = next ?? ''
  }}>
    <input aria-label="Folder path" maxLength={240} onChange={event => event.target.setCustomValidity('')}
      defaultValue={value} placeholder="Folder / Subfolder" />
    <button type="submit">Move</button>
  </form>
}

interface DirectoryProps {
  state: WorkspaceState
  commands: PageCommands
  select: (projectId: string, listId?: string) => void
}

const types = [
  ['project', 'folder', 'Project'],
  ['list', 'list', 'List'],
  ['note', 'pencil', 'Note'],
  ['doc', 'page', 'Document'],
] as const

export function NewItem({ state, commands, select, projectId, close, createdProject }: DirectoryProps & {
  projectId?: string
  close: () => void
  createdProject: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [kind, setKind] = useState<typeof types[number][0]>('project')
  const [error, setError] = useState('')
  const projects = state.projects.filter(project => !project.archivedAt)
  const active = useFragment()
  const parent = active.startsWith('workspace-pages/')
    ? state.knowledgeDocuments?.find(page => pagePath(page.id) === active)?.projectId
    : active === 'workspace-content' || !active ? projectId : undefined
  useLayoutEffect(() => {dialog.current?.showModal()}, [])
  useLayoutEffect(() => {dialog.current?.querySelector('input')?.focus()}, [kind])
  const label = kind === 'project' ? 'Project name' : kind === 'list' ? 'List name' : 'Page title'
  return <dialog className="workspace-setup new-item" ref={dialog} aria-label="New item" onClose={close}>
    <div className="settings-heading">
      <h2>New personal item</h2>
      <button type="button" aria-label="Cancel" onClick={close}><WorkspaceIcon name="close" /></button>
    </div>
    <div className="item-types">
      {types.map(([id, icon, name]) => <button key={id} type="button" aria-pressed={kind === id}
        onClick={() => {setKind(id); setError('')}}><WorkspaceIcon name={icon} />{name}</button>)}
    </div>
    <form onSubmit={event => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      const title = String(data.get('name')).trim()
      const project = String(data.get('project') ?? '')
      if (!title) {setError('Enter a name.'); return}
      try {
        if (kind === 'project') {
          commands.addProject(title)
          createdProject()
        } else if (kind === 'list') {
          const list = commands.addTaskList(project, title)
          select(project, list.id)
        } else {
          const page = commands.addKnowledgeDocument(title, { kind, content: '', projectId: project || undefined })
          window.location.hash = pagePath(page.id)
        }
        close()
      } catch (error_) {setError(errorMessage(error_))}
    }}>
      <input name="name" required aria-label={label} placeholder={label} autoComplete="off" />
      {kind !== 'project' && <select key={kind === 'list' ? 'list' : 'page'} name="project" aria-label="Location"
        required={kind === 'list'} defaultValue={parent ?? (kind === 'list' ? projects[0]?.id : '')}>
        {kind !== 'list' && <option value="">Personal</option>}
        {projects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>}
      {error && <p role="alert">{error}</p>}
      {kind === 'list' && !projects.length ? <p>Create a project first to hold this list.</p>
        : <button type="submit">{kind === 'project' ? 'Add project' : kind === 'list' ? 'Create list' : kind === 'note' ? 'Create note' : 'Create document'}</button>}
    </form>
  </dialog>
}

export function Pages({ state, commands, select, create }: DirectoryProps & { create: () => void }) {
  const active = useFragment()
  const [query, search] = useState('')
  const [error, setError] = useState('')
  const [move, setMove] = useState('')
  const body = useRef<HTMLTextAreaElement>(null)
  if (!active.startsWith('workspace-pages')) {return null}
  const pages = state.knowledgeDocuments ?? []
  const current = pages.find(page => pagePath(page.id) === active)
  const folders = state.projects.filter(item => !item.archivedAt)
  const names = new Map(state.projects.map(item => [item.id, item.name]))
  const items = [...folders, ...pages, ...(state.lists ?? []).filter(list => folders.some(item => item.id === list.projectId))]
  const matches = items.filter(item => ('title' in item ? item.title + ' ' + item.content : item.name)
    .toLowerCase().includes(query.trim().toLowerCase()))
  function edit(action: () => void) {
    try {action(); setError('')} catch {setError('Could not save this change. Check available storage and try again.')}
  }
  const options = folders.map(item => <option key={item.id} value={item.id}>{item.name}</option>)
  return <main id="workspace-pages" className="hub" aria-label="Personal" tabIndex={-1}>
    <div className="hub-inner">
      <header>
        {current ? <a href="#workspace-pages">‹ Personal</a> : <h2>Personal</h2>}
        <button className="primary" type="button" onClick={create}><WorkspaceIcon name="plus" />New item</button>
      </header>
      {error && <p role="alert">{error}</p>}
      {current ? <div className="page-paper" key={current.id}>
        <div className="hub-row">
          <span>{current.kind === 'doc' ? 'Document' : 'Note'}</span>
          <select aria-label="Page project" value={current.projectId ?? ''}
            onChange={event => edit(() => commands.changeKnowledgeDocumentProject(current.id, event.target.value || null))}>
            <option value="">Personal</option>{options}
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
        <FolderInput value={current.folder} save={folder => edit(() => commands.movePage('page', current.id, folder))} />
        <input className="page-title" aria-label="Page title" defaultValue={current.title}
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
        <input type="search" aria-label="Search personal items" placeholder="Search projects, lists, notes and documents…" value={query} onChange={event => search(event.target.value)} />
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
              <small>{[names.get(item.projectId ?? '') ?? 'Personal', item.folder].filter(Boolean).join(' / ')}</small>
            </div>
            <button type="button" aria-label={'Move ' + title + ' to folder'} title="Move to folder" aria-expanded={move === key}
              onClick={() => setMove(move === key ? '' : key)}><WorkspaceIcon name="folder" /></button>
            {move === key && <FolderInput value={item.folder} save={folder => edit(() => {
              commands.movePage(isList ? 'list' : 'page', item.id, folder)
              setMove('')
            })} />}
          </li>
        })}</ul>
        {!matches.length && <p>{query ? 'No matching items.' : 'Start with a project, note or document.'}</p>}
      </>}
    </div>
  </main>
}
