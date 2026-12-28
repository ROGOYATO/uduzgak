import { useRef, useState } from 'react'
import type { WorkspaceCommands } from './application/workspace-commands'
import type { WorkspaceState } from './domain/workspace'
import type { Project } from './domain/project'
import { validFolder } from './domain/page-folder'
import { pagePath } from './PageTree'
import { useFragment } from './WorkspaceSectionNavigation'
import { WorkspaceIcon } from './WorkspaceIcon'
import { download } from './file-store'

export type PageCommands = Pick<WorkspaceCommands, 'addKnowledgeDocument' | 'renameKnowledgeDocument' |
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

export function Pages({ state, commands, project, select }: {
  state: WorkspaceState
  commands: PageCommands
  project?: Project
  select: (projectId: string, listId: string) => void
}) {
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
  const items = [...pages, ...(state.lists ?? []).filter(list => folders.some(item => item.id === list.projectId))]
  const matches = items.filter(item => ('title' in item ? item.title + ' ' + item.content : item.name)
    .toLowerCase().includes(query.trim().toLowerCase()))
  function edit(action: () => void) {
    try {action(); setError('')} catch {setError('Could not save this change. Check available storage and try again.')}
  }
  const options = folders.map(item => <option key={item.id} value={item.id}>{item.name}</option>)
  return <main id="workspace-pages" className="hub" aria-label="Pages" tabIndex={-1}>
    <div className="hub-inner">
      <header>
        {current ? <a href="#workspace-pages">‹ All pages</a> : <h2>Pages</h2>}
        <a href="#workspace-content">View tasks</a>
      </header>
      {error && <p role="alert">{error}</p>}
      {current ? <div className="page-paper" key={current.id}>
        <div className="hub-row">
          <span>{current.kind === 'doc' ? 'Document' : 'Note'}</span>
          <select aria-label="Page project" value={current.projectId ?? ''}
            onChange={event => edit(() => commands.changeKnowledgeDocumentProject(current.id, event.target.value || null))}>
            <option value="">Workspace</option>{options}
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
        <small>{current.content.trim() ? current.content.trim().split(/\s+/).length : 0} words · Local to this workspace</small>
      </div> : <>
        <form className="hub-row hub-box" onSubmit={event => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          const title = String(data.get('title')).trim()
          const kind = data.get('kind')
          const parent = String(data.get('project'))
          if (!title) {return}
          edit(() => {
            if (kind === 'list') {
              if (!parent) {setError('Choose a project for this list.'); return}
              const list = commands.addTaskList(parent, title)
              select(parent, list.id)
              return
            }
            const page = commands.addKnowledgeDocument(title, { kind: kind === 'note' ? 'note' : 'doc', content: '', projectId: parent || undefined })
            window.location.hash = pagePath(page.id)
          })
        }}>
          <select name="kind" aria-label="Page type"><option value="doc">Document</option><option value="note">Note</option><option value="list">List</option></select>
          <input className="grow" name="title" aria-label="New page title" required placeholder="Page title" />
          <select name="project" aria-label="New page project" defaultValue={project?.id ?? ''}>
            <option value="">Workspace</option>{options}
          </select>
          <button className="primary" type="submit"><WorkspaceIcon name="plus" />Create page</button>
        </form>
        <div className="hub-row"><h3>All pages</h3><input type="search" aria-label="Search pages" placeholder="Search pages" value={query} onChange={event => search(event.target.value)} /></div>
        <ul className="hub-list">{matches.map(item => {
          const isList = 'name' in item
          const key = (isList ? 'list-' : 'page-') + item.id
          const title = isList ? item.name : item.title
          return <li key={key}>
            <WorkspaceIcon name={isList ? 'list' : item.kind === 'doc' ? 'page' : 'pencil'} />
            <div className="grow">{isList ? <button type="button" className="link" onClick={() => select(item.projectId, item.id)}>{title}</button>
              : <a href={'#' + pagePath(item.id)}>{title}</a>}
              <small>{[names.get(item.projectId ?? '') ?? 'Workspace', item.folder].filter(Boolean).join(' / ')}</small>
            </div>
            <button type="button" aria-label={'Move ' + title + ' to folder'} title="Move to folder" aria-expanded={move === key}
              onClick={() => setMove(move === key ? '' : key)}><WorkspaceIcon name="folder" /></button>
            {move === key && <FolderInput value={item.folder} save={folder => edit(() => {
              commands.movePage(isList ? 'list' : 'page', item.id, folder)
              setMove('')
            })} />}
          </li>
        })}</ul>
        {!matches.length && <p>{query ? 'No matching pages.' : 'Create a document or note here, or choose a project for a task list.'}</p>}
      </>}
    </div>
  </main>
}
