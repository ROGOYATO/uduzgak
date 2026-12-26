import { ProjectColorPicker } from './ProjectColorPicker'
import type { ProjectColor } from './domain/project-color'
import { ProjectEditor, ListCreator, ListEditor } from './WorkspaceHierarchyEditing'
import type { useWorkspaceHierarchyEditing } from './WorkspaceHierarchyEditing'
import { RelativeReorder } from './RelativeReorder'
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

export function WorkspaceProjectManagement({
  project, color, onColorChange, activeProjects, areas, projectLists, listCounts, projectEditing, listEditing,
  reportError, onProjectRemoved, onChangeProjectArea, onDeleteTaskList, onMoveTaskList,
  onMoveTaskListBefore, onMoveTaskListAfter, onMoveProject, onMoveProjectBefore,
  onMoveProjectAfter, onArchiveProject, onDeleteProject, onSaveProjectTemplate,
}: WorkspaceProjectManagementProps) {
  return (
    <details className="project-management" tabIndex={-1} id={`project-management-${project.id}`}>
      <summary><h3>Project management</h3></summary>
      {onColorChange && <ProjectColorPicker id={project.id} color={color} onChange={onColorChange} />}
      <ProjectEditor project={project} editing={projectEditing} />
      <div className="project-order">
      {onMoveProjectBefore ? (
        <div className="workspace-native-drag">
          <button type="button" draggable aria-label={`Drag project ${project.name}`}
            onDragStart={event => {
              event.dataTransfer.setData('application/x-uduzgak-project',project.id)
              event.dataTransfer.effectAllowed='move'
            }}>Drag</button>
          {onMoveProjectAfter ? (
            <button type="button" aria-label={`Drop after project ${project.name}`}
              onDragOver={event=>event.preventDefault()}
              onDrop={event=>{
                event.preventDefault()
                const source=event.dataTransfer.getData('application/x-uduzgak-project')
                if(source && source!==project.id){onMoveProjectAfter(source,project.id)}
              }}>After</button>
          ) : null}
          <button type="button" aria-label={`Drop before project ${project.name}`}
            onDragOver={event=>event.preventDefault()}
            onDrop={event=>{
              event.preventDefault()
              const source=event.dataTransfer.getData('application/x-uduzgak-project')
              if(source && source!==project.id){onMoveProjectBefore(source,project.id)}
            }}>Before</button>
        </div>
      ) : null}
      {onMoveProjectBefore ? (
        <RelativeReorder label={`project ${project.name}`}
          getCandidates={() => activeProjects.filter(candidate => candidate.id !== project.id && candidate.areaId === project.areaId).map(candidate => ({ id: candidate.id, label: candidate.name }))}
          onMoveBefore={candidate => onMoveProjectBefore(project.id, candidate.id)} />
      ) : null}
      {onMoveProject ? (
        <>
          <button
            type="button"
            onClick={() => onMoveProject(project.id, 'up')}
          >
            <span className="sr">Move project {project.name} up</span><span aria-hidden="true">↑</span>
          </button>
          <button
            type="button"
            onClick={() => onMoveProject(project.id, 'down')}
          >
            <span className="sr">Move project {project.name} down</span><span aria-hidden="true">↓</span>
          </button>
        </>
      ) : null}
      </div>
      {onChangeProjectArea ? (
        <>
          <label htmlFor={`project-area-${project.id}`}>
            Area for {project.name}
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

      {listEditing.canCreate ? (
        <section>
          <h3>Lists for {project.name}</h3>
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
                    {onMoveTaskListBefore ? (
                      <div className="workspace-native-drag">
                        <button type="button" draggable aria-label={`Drag list ${list.name}`}
                          onDragStart={event=>{
                            event.dataTransfer.setData('application/x-uduzgak-list',list.id)
                            event.dataTransfer.effectAllowed='move'
                          }}>Drag</button>
                        {onMoveTaskListAfter ? (
                          <button type="button" aria-label={`Drop after list ${list.name}`}
                            onDragOver={event=>event.preventDefault()}
                            onDrop={event=>{
                              event.preventDefault()
                              const source=event.dataTransfer.getData('application/x-uduzgak-list')
                              if(source && source!==list.id){onMoveTaskListAfter(source,list.id)}
                            }}>After</button>
                        ) : null}
                        <button type="button" aria-label={`Drop before list ${list.name}`}
                          onDragOver={event=>event.preventDefault()}
                          onDrop={event=>{
                            event.preventDefault()
                            const source=event.dataTransfer.getData('application/x-uduzgak-list')
                            if(source && source!==list.id){onMoveTaskListBefore(source,list.id)}
                          }}>Before</button>
                      </div>
                    ) : null}
                    {onMoveTaskListBefore ? (
                      <RelativeReorder label={`list ${list.name}`}
                        getCandidates={() => projectLists.filter(candidate => candidate.id !== list.id).map(candidate => ({ id: candidate.id, label: candidate.name }))}
                        onMoveBefore={candidate => onMoveTaskListBefore(list.id, candidate.id)} />
                    ) : null}
                    {onMoveTaskList ? (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            onMoveTaskList(list.id, 'up')
                          }
                        >
                          <span className="sr">Move list {list.name} up</span><span aria-hidden="true">↑</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onMoveTaskList(list.id, 'down')
                          }
                        >
                          <span className="sr">Move list {list.name} down</span><span aria-hidden="true">↓</span>
                        </button>
                      </>
                    ) : null}
                    <ListEditor list={list} editing={listEditing} />
                    {onDeleteTaskList ? (
                      <button
                        type="button"
                        onClick={() => onDeleteTaskList(list.id)}
                      >
                        Delete list {list.name}
                      </button>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      ) : null}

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
          Save project as template {project.name}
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
          Archive project {project.name}
        </button>
      ) : null}

      {onDeleteProject ? (
        <button
          type="button"
          onClick={() => {
            if (onDeleteProject(project.id) === false) {return}
            onProjectRemoved(project.id)
          }}
        >
          Delete project {project.name}
        </button>
      ) : null}
      </div>
    </details>
  )
}
