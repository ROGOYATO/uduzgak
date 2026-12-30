import { useState } from 'react'
import type { TreeFile } from './Files'
import { FolderPicker } from './ItemActions'
import type { Folders, Organize } from './ItemActions'
import { PageTree, pagePath } from './PageTree'
import { section, useFragment } from './WorkspaceSectionNavigation'
import type { KnowledgeDocument } from './domain/knowledge-document'
import type { ProjectColor } from './domain/project-color'
import { projectColorValue } from './domain/project-color'
import type { TaskList } from './domain/task-list'
import { WorkspaceIcon } from './WorkspaceIcon'
import type { Area } from './domain/area'
import type { Project } from './domain/project'

interface ProjectSelection {
  projects: ReadonlyArray<Project>
  selected: string
  countTasks: (projectId: string) => number
  listsByProject: ReadonlyMap<string, Array<TaskList>>
  listId?: string
  onSelect: (projectId: string, listId?: string) => void
}

interface ProjectNavigationProps extends ProjectSelection {
  files?: Array<TreeFile>
  openFile?: (file: TreeFile) => void
  manage?: (id: string) => void
  moveProject?: (id: string, path?: string) => void
  folders?: Folders
  organize?: Organize
  expanded?: boolean
  pages?: ReadonlyArray<KnowledgeDocument>
  colors?: Record<string, ProjectColor>
  areas: ReadonlyArray<Area>
  counts: ReadonlyMap<string, number>
}

function projectLabel(project: Project, count: number) {
  return `${project.name} (${count} ${count === 1 ? 'task' : 'tasks'})`
}

/** The desktop project tree and narrow-screen picker use the same selection. */
export function WorkspaceProjectNavigation({ files, openFile, manage, moveProject, folders, organize, expanded, pages = [], colors, areas, projects, selected, listId, listsByProject, counts, countTasks, onSelect }: ProjectNavigationProps) {
  const [menu, setMenu] = useState<string>()
  const active = useFragment()
  const projectIds = new Set(projects.map(project => project.id))
  const byProject = new Map<string | undefined, Array<TreeFile>>()
  for (const file of files ?? []) {
    const key = file.projectId && projectIds.has(file.projectId) ? file.projectId : undefined
    if (!byProject.has(key)) {byProject.set(key, [])}
    byProject.get(key)?.push(key === file.projectId ? file : { ...file, folder: undefined, projectId: undefined })
  }
  const tasks = section(active, true) === 'workspace-content'
  const documents = new Map<string | undefined, Array<KnowledgeDocument>>()
  for (const page of pages) {
    if (!documents.has(page.projectId)) {documents.set(page.projectId, [])}
    documents.get(page.projectId)?.push(page)
  }
  const knownAreas = new Set(areas.map(area => area.id))
  const groups = new Map<string | undefined, Array<Project>>()
  const nested = []
  for (const project of projects) {
    if (project.folder) {
      nested.push({ folder: project.folder, row: projectButton(project),
        current: selected === project.id || Boolean(documents.get(project.id)?.some(page => active === pagePath(page.id))) })
      continue
    }
    const key = project.areaId !== undefined && knownAreas.has(project.areaId) ? project.areaId : undefined
    const group = groups.get(key)
    if (group) {group.push(project)}
    else {groups.set(key, [project])}
  }

  function projectButton(project: Project) {
    const count = countTasks(project.id)
    const projectFiles = byProject.get(project.id)
    const lists = listsByProject.get(project.id) ?? []
    const paths = folders?.get(project.id)
    const projectPages = documents.get(project.id) ?? []
    const button = (
      <button type="button" className="workspace-project-choice" title={project.name}
        aria-label={projectLabel(project, count)} aria-pressed={tasks && selected === project.id && !listId}
        onClick={() => onSelect(project.id)}>
        <span className="project-dot" style={{ backgroundColor: projectColorValue(project.id, colors) }} aria-hidden="true" />
        <span>{project.name}</span>{count > 0 ? <small>{count}</small> : null}
      </button>
    )
    return <div className="tree-node" key={project.id} onKeyDown={event => {
      if (event.key === 'Escape' && menu === project.id) {
        setMenu(undefined)
        event.currentTarget.querySelector<HTMLButtonElement>('.project-menu-toggle')?.focus()
      }
    }}>
      {button}
      {organize && <button type="button" title="New item in project" aria-label={'Add to ' + project.name} className="project-add"
        onClick={() => organize({ kind: 'new', destination: { projectId: project.id } })}><WorkspaceIcon name="plus" /></button>}
      {manage && <button type="button" className="project-menu-toggle" aria-label={'Project menu for ' + project.name}
        title="Project menu" aria-expanded={menu === project.id} onClick={() => setMenu(menu === project.id ? undefined : project.id)}>
        <WorkspaceIcon name="more" /></button>}
      {menu === project.id && <div className="project-menu">
        <button type="button" onClick={() => {setMenu(undefined); manage?.(project.id)}}>
          <WorkspaceIcon name="settings" />Manage project
        </button>
        {folders?.get(undefined)?.size && moveProject ? <form onSubmit={event => {
          event.preventDefault()
          const path = String(new FormData(event.currentTarget).get('folder') ?? '')
          moveProject(project.id, path || undefined)
          setMenu(undefined)
        }}>
          <FolderPicker folders={folders} folder={project.folder} />
          <button type="submit">Move project</button>
        </form> : null}
      </div>}
      {paths?.size || lists.length || projectPages.length || projectFiles?.length ? (
        <details open={expanded || selected === project.id || projectPages.some(page => active === pagePath(page.id)) || undefined}>
          <summary aria-label={`Items in ${project.name}`} title="Toggle items"><WorkspaceIcon name="chevron" /></summary>
          <PageTree files={projectFiles} openFile={openFile} projectId={project.id} paths={paths} organize={organize} expanded={expanded} pages={projectPages} lists={lists} active={active} selectedList={tasks ? listId : undefined} select={onSelect} counts={counts} />
        </details>
      ) : null}
    </div>
  }

  return (
      <nav className="workspace-project-tree" aria-label={expanded ? 'Browse folders' : 'Folder tree'}>
        {areas.map(area => {
          const group = groups.get(area.id)
          return group ? (
            <details key={area.id} open className="workspace-project-group">
              <summary><h3>{area.name}</h3></summary>
              {group.map(projectButton)}
            </details>
          ) : null
        })}
        {groups.get(undefined)?.map(projectButton)}
        {(documents.has(undefined) || folders?.has(undefined) || byProject.has(undefined)) && <PageTree projects={nested} files={byProject.get(undefined)} openFile={openFile} paths={folders?.get(undefined)} expanded={expanded} organize={organize} pages={documents.get(undefined) ?? []} active={active} />}
      </nav>
  )
}

export function WorkspaceProjectPicker({ projects, selected, listId, listsByProject, countTasks, onSelect }: ProjectSelection) {
  return (
    <div className="workspace-project-picker">
      <label htmlFor="project-view">View project</label>
      <select id="project-view" value={selected} onChange={event => onSelect(event.target.value)}>
        <option value="all">All projects</option>
        {projects.map(project => {
          const count = countTasks(project.id)
          return <option key={project.id} value={project.id}>{projectLabel(project, count)}</option>
        })}
      </select>
      {selected !== 'all' && listsByProject.get(selected)?.length ? (
        <select aria-label="View list" value={listId ?? ''} onChange={event => onSelect(selected, event.target.value || undefined)}>
          <option value="">All lists</option>
          {listsByProject.get(selected)?.map(list => <option key={list.id} value={list.id}>{list.name}</option>)}
        </select>
      ) : null}
    </div>
  )
}
