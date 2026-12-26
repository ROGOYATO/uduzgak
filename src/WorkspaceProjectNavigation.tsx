import { WorkspaceIcon } from './WorkspaceIcon'
import type { Area } from './domain/area'
import type { Project } from './domain/project'

interface ProjectNavigationProps {
  onSettings: () => void
  creator?: React.ReactNode
  areas: ReadonlyArray<Area>
  projects: ReadonlyArray<Project>
  selected: string
  countTasks: (projectId: string) => number
  onSelect: (projectId: string) => void
}

function projectLabel(project: Project, count: number) {
  return `${project.name} (${count} ${count === 1 ? 'task' : 'tasks'})`
}

/** The desktop project tree and narrow-screen picker use the same selection. */
export function WorkspaceProjectNavigation({ onSettings, creator, areas, projects, selected, countTasks, onSelect }: ProjectNavigationProps) {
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
    return (
      <button key={project.id} type="button" className="workspace-project-choice"
        aria-label={projectLabel(project, count)} aria-pressed={selected === project.id} onClick={() => onSelect(project.id)}>
        <span className="project-dot" aria-hidden="true" />
        <span>{project.name}</span>{count > 0 ? <small>{count}</small> : null}
      </button>
    )
  }

  return (
    <aside className="workspace-project-sidebar" aria-label="Project navigation">
      <nav className="workspace-project-tree" aria-label="Projects">

        <button type="button" className="workspace-project-choice" aria-pressed={selected === 'all'} onClick={() => onSelect('all')}>
          <WorkspaceIcon name="folder" /> All projects
        </button>
        <h2>Projects</h2>
        {areas.map(area => {
          const group = groups.get(area.id)
          return group ? (
            <div key={area.id} className="workspace-project-group">
              <h3>{area.name}</h3>
              {group.map(projectButton)}
            </div>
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
