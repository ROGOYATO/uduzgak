import type { ProjectColor } from './domain/project-color'
import { projectColorValue } from './domain/project-color'
import { useState } from 'react'
import type { TaskList } from './domain/task-list'
import { WorkspaceIcon } from './WorkspaceIcon'
import type { Area } from './domain/area'
import type { Project } from './domain/project'

interface ProjectNavigationProps {
  colors?: Record<string, ProjectColor>
  onSettings: () => void
  creator?: React.ReactNode
  areas: ReadonlyArray<Area>
  projects: ReadonlyArray<Project>
  selected: string
  countTasks: (projectId: string) => number
  listsByProject: ReadonlyMap<string, Array<TaskList>>
  counts: ReadonlyMap<string, number>
  listId?: string
  onSelect: (projectId: string, listId?: string) => void
}

function projectLabel(project: Project, count: number) {
  return `${project.name} (${count} ${count === 1 ? 'task' : 'tasks'})`
}

/** The desktop project tree and narrow-screen picker use the same selection. */
export function WorkspaceProjectNavigation({ colors, onSettings, creator, areas, projects, selected, listId, listsByProject, counts, countTasks, onSelect }: ProjectNavigationProps) {
  const [collapsed, setCollapsed] = useState(false)
  const knownAreas = new Set(areas.map(area => area.id))
  const groups = new Map<string | undefined, Array<Project>>()
  for (const project of projects) {
    const key = project.areaId !== undefined && knownAreas.has(project.areaId) ? project.areaId : undefined
    const group = groups.get(key)
    if (group) {group.push(project)}
    else {groups.set(key, [project])}
  }

  function projectButton(project: Project) {
    const count = countTasks(project.id)
    const lists = listsByProject.get(project.id) ?? []
    const button = (
      <button type="button" className="workspace-project-choice" title={project.name}
        aria-label={projectLabel(project, count)} aria-pressed={selected === project.id && !listId}
        onClick={() => onSelect(project.id)}>
        <span className="project-dot" style={{ backgroundColor: projectColorValue(project.id, colors) }} aria-hidden="true" />
        <span>{project.name}</span>{count > 0 ? <small>{count}</small> : null}
      </button>
    )
    return <div className="tree-node" key={project.id}>
      {button}
      {lists.length > 0 ? (
        <details open={selected === project.id || undefined}>
          <summary aria-label={`Lists in ${project.name}`} title="Toggle lists"><WorkspaceIcon name="chevron" /></summary>
          {lists.map(list => (
            <button key={list.id} type="button" className="workspace-project-choice tree-list"
              aria-pressed={listId === list.id} title={list.name} onClick={() => onSelect(project.id, list.id)}>
              <WorkspaceIcon name="list" /><span>{list.name}</span><small>{counts.get(list.id) ?? 0}</small>
            </button>
          ))}
        </details>
      ) : null}
    </div>
  }

  return (
    <aside data-collapsed={collapsed} className="workspace-project-sidebar" aria-label="Project navigation">
      <button type="button" className="collapse-tree" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}><WorkspaceIcon name="panel" /></button>
      <nav className="workspace-project-tree" aria-label="Projects">

        <button type="button" className="workspace-project-choice" aria-pressed={selected === 'all'} onClick={() => onSelect('all')}>
          <WorkspaceIcon name="folder" /> All projects
        </button>
        <h2>Projects</h2>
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
      </nav>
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
      {projects.length > 0 && creator ? (
        <details id="new-project">
          <summary aria-label="New project"><WorkspaceIcon name="plus" /> New project</summary>
          {creator}
        </details>
      ) : null}
      <button className="setup-trigger" type="button" onClick={onSettings} aria-haspopup="dialog" aria-label="Workspace settings" title="Areas, custom fields, people and tags">
        <WorkspaceIcon name="settings" /><span>Workspace settings</span>
      </button>
    </aside>
  )
}
