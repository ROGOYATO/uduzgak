import { useState } from 'react'
import { ProjectColorPicker } from './ProjectColorPicker'
import type { ProjectColor } from './domain/project-color'
import { ProjectEditor, ListCreator, ListEditor } from './WorkspaceHierarchyEditing'
import type { useWorkspaceHierarchyEditing } from './WorkspaceHierarchyEditing'
import { HierarchyOrder } from './HierarchyOrder'
import { WorkspaceIcon } from './WorkspaceIcon'
import { errorMessage } from './workspace-ui-error'
import type { MoveDirection } from './domain/manual-order'
import type { WorkspaceState } from './domain/workspace'

export interface ProjectManagementCommands {
  onChangeProjectArea?: (projectId: string, areaId: string | null) => void | boolean
  onDeleteTaskList?: (listId: string) => void | boolean
  onMoveTaskList?: (listId: string, direction: MoveDirection) => void | boolean
  onMoveTaskListBefore?: (listId: string, targetListId: string) => void | boolean
  onMoveTaskListAfter?: (listId: string, targetListId: string) => void | boolean
  onMoveProject?: (projectId: string, direction: MoveDirection) => void | boolean
  onMoveProjectBefore?: (projectId: string, targetProjectId: string) => void | boolean
  onMoveProjectAfter?: (projectId: string, targetProjectId: string) => void | boolean
  onArchiveProject?: (projectId: string) => void | boolean
  onDeleteProject?: (projectId: string) => void | boolean
  onSaveProjectTemplate?: (projectId: string, name: string) => void | boolean
}

interface WorkspaceProjectManagementProps extends ProjectManagementCommands {
  color?: ProjectColor
  onColorChange?: (color?: ProjectColor) => void
  project: WorkspaceState['projects'][number]
  activeProjects: WorkspaceState['projects']
  areas: NonNullable<WorkspaceState['areas']>
  projectLists: NonNullable<WorkspaceState['lists']>
  listCounts: ReadonlyMap<string, number>
  projectEditing: ReturnType<typeof useWorkspaceHierarchyEditing>['project']
  listEditing: ReturnType<typeof useWorkspaceHierarchyEditing>['list']
  reportError: (message: string | null) => void
  onProjectRemoved: (projectId: string) => void
}

export function WorkspaceProjectManagement(props: WorkspaceProjectManagementProps) {
  const [visited, setVisited] = useState(false)
  return (
    <details className="project-management" tabIndex={-1} id={`project-management-${props.project.id}`}
      onKeyDown={event => {
        if (event.key === 'Escape' && !event.defaultPrevented && !document.activeElement?.matches('input,select,textarea')) {
          event.currentTarget.open = false
        }
      }}
      onToggle={event => {
        if (event.currentTarget.open) {setVisited(true)}
        else {event.currentTarget.closest('.workspace-project')?.querySelector<HTMLAnchorElement>('.project-management-link')?.focus()}
      }}>
      <summary title="Close project management">
        <h3>Project management</h3><span>{props.project.name}</span><WorkspaceIcon name="close" />
      </summary>
      {visited && <ProjectControls {...props} />}
    </details>
  )
}

function ProjectControls({
  project, color, onColorChange, activeProjects, areas, projectLists, listCounts, projectEditing, listEditing,
  reportError, onProjectRemoved, onChangeProjectArea, onDeleteTaskList, onMoveTaskList,
  onMoveTaskListBefore, onMoveTaskListAfter, onMoveProject, onMoveProjectBefore,
  onMoveProjectAfter, onArchiveProject, onDeleteProject, onSaveProjectTemplate,
}: WorkspaceProjectManagementProps) {
  return (
    <>
      <div className="project-config">
        <div>
          {onColorChange && <ProjectColorPicker id={project.id} color={color} onChange={onColorChange} />}
          <ProjectEditor project={project} editing={projectEditing} />
          <div className="project-options">
            {activeProjects.length > 1 && <HierarchyOrder kind="project" item={project}
              siblings={() => activeProjects.filter(other => other.areaId === project.areaId)}
              move={onMoveProject} before={onMoveProjectBefore} after={onMoveProjectAfter} />}
            {onChangeProjectArea ? (
              <>
                <label htmlFor={`project-area-${project.id}`}>
                  Area<span className="sr"> for {project.name}</span>
                </label>
                <select
                  id={`project-area-${project.id}`}
                  value={project.areaId ?? ''}
                  onChange={(event) =>
                    onChangeProjectArea(
                      project.id,
                      event.target.value || null,
                    )
                  }
                >
                  <option value="">No area</option>
                  {areas.map((area) => (
                    <option key={area.id} value={area.id}>
                      {area.name}
                    </option>
                  ))}
                </select>
              </>
            ) : null}
          </div>
        </div>
        {listEditing.canCreate ? (
          <section className="project-lists">
            <h3>Lists<span className="sr"> for {project.name}</span></h3>
            <ListCreator project={project} editing={listEditing} />

            {projectLists.length === 0 ? (
              <p>No lists yet.</p>
            ) : (
              <ul>
                {projectLists.map((list) => {
                  const count = listCounts.get(list.id) ?? 0
                  return (
                    <li key={list.id}>
                      <span>
                        {list.name} ({count} {count === 1 ? 'task' : 'tasks'})
                      </span>
                      {projectLists.length > 1 && <HierarchyOrder kind="list" item={list} siblings={() => projectLists}
                        move={onMoveTaskList} before={onMoveTaskListBefore} after={onMoveTaskListAfter} />}
                      <ListEditor list={list} editing={listEditing} />
                      {onDeleteTaskList ? (
                        <button
                          type="button"
                          aria-label={`Delete list ${list.name}`} title="Delete list"
                          onClick={() => onDeleteTaskList(list.id)}
                        >
                          <WorkspaceIcon name="trash" />
                        </button>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        ) : null}
      </div>
      <div className="project-actions">
        {onSaveProjectTemplate ? (
          <button
            type="button"
            onClick={() => {
              try {
                if (onSaveProjectTemplate(project.id, project.name) === false) {return}
                reportError(null)
              } catch (error_) {
                reportError(errorMessage(error_))
              }
            }}
          >
            Save project as template <span className="sr">{project.name}</span>
          </button>
        ) : null}

        {onArchiveProject ? (
          <button
            type="button"
            onClick={() => {
              if (onArchiveProject(project.id) === false) {return}
              onProjectRemoved(project.id)
            }}
          >
            Archive project <span className="sr">{project.name}</span>
          </button>
        ) : null}

        {onDeleteProject ? (
          <button
            type="button"
            className="delete-project"
            onClick={() => {
              if (onDeleteProject(project.id) === false) {return}
              onProjectRemoved(project.id)
            }}
          >
            Delete project <span className="sr">{project.name}</span>
          </button>
        ) : null}
      </div>
    </>
  )
}
