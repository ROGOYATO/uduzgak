import { WorkspaceIcon } from './WorkspaceIcon'
import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { getTaskTrackedMinutes } from './domain/task'
import type { Task } from './domain/task'
import type { WorkspaceState } from './domain/workspace'
import { TaskRelationshipEditor } from './TaskRelationshipEditing'
import type { useTaskRelationshipEditing } from './TaskRelationshipEditing'
import { TaskCustomFieldEditor } from './TaskCustomFieldEditing'
import type { useTaskCustomFieldEditing } from './TaskCustomFieldEditing'
import { SubtaskCreator } from './WorkspaceHierarchyEditing'
import type { useWorkspaceHierarchyEditing } from './WorkspaceHierarchyEditing'
import { TaskChecklistEditor } from './TaskChecklistEditing'
import type { useTaskChecklistEditing } from './TaskChecklistEditing'
import { TaskTextEditor } from './TaskTextEditing'
import type { useTaskTextEditing } from './TaskTextEditing'
import { TaskTimeEditor } from './TaskTimeEditing'
import type { useTaskTimeEditing } from './TaskTimeEditing'
import { TaskAttachments } from './TaskAttachments'
import type { TaskAttachmentCommands } from './TaskAttachments'
import { TaskRecurrenceEditor } from './TaskRecurrenceEditor'
import type { TaskRecurrenceCommands } from './TaskRecurrenceEditor'

export interface TaskDetailCommands extends TaskAttachmentCommands, TaskRecurrenceCommands {
  onChangeTaskAssignee?: (taskId: string, personId: string, assigned: boolean) => void | boolean
  onChangeTaskTag?: (taskId: string, tagId: string, assigned: boolean) => void | boolean
  onChangeTaskList?: (taskId: string, listId: string | null) => void | boolean
  onChangeTaskProject?: (taskId: string, projectId: string) => void | boolean
}

interface TaskDetailPanelProps extends TaskDetailCommands {
  task: Task
  people: NonNullable<WorkspaceState['people']>
  tags: NonNullable<WorkspaceState['tags']>
  customFields: NonNullable<WorkspaceState['customFields']>
  lists: NonNullable<WorkspaceState['lists']>
  activeProjects: WorkspaceState['projects']
  relationshipEditing: ReturnType<typeof useTaskRelationshipEditing>
  customFieldEditing: ReturnType<typeof useTaskCustomFieldEditing>
  subtaskEditing: ReturnType<typeof useWorkspaceHierarchyEditing>['task']
  taskChecklistEditing: ReturnType<typeof useTaskChecklistEditing>
  textEditing: ReturnType<typeof useTaskTextEditing>
  taskTimeEditing: ReturnType<typeof useTaskTimeEditing>
  reportError: (message: string | null) => void
  onClose: () => void
  children?: ReactNode
}

export function TaskDetailPanel({
  task, people, tags, customFields, lists, activeProjects,
  relationshipEditing, customFieldEditing, subtaskEditing, taskChecklistEditing,
  textEditing, taskTimeEditing, reportError, onClose, children,
  onChangeTaskAssignee, onChangeTaskTag, onChangeTaskList, onChangeTaskProject,
  onAddTaskAttachment, onDeleteTaskAttachment, onChangeTaskRecurrence,
}: TaskDetailPanelProps) {
  const project = activeProjects.find(item => item.id === task.projectId)
  const list = lists.find(item => item.id === task.listId)
  const tracked = Number(getTaskTrackedMinutes(task).toFixed(1))
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    const heading = headingRef.current
    const panel = heading?.closest('aside')
    if (panel) {panel.scrollTop = 0}
    heading?.focus()
  }, [task.id])

  return (
    <aside id="task-detail-panel" className="task-detail-panel" onKeyDown={event => {
      if (event.key === "Escape" && !event.defaultPrevented && !document.activeElement?.matches("input,select,textarea")) {onClose()}
    }} aria-label="Task details">
      <div className="task-detail-heading">
        <div>
          {project && <p className="detail-path">{[project.name, list?.name ?? 'Tasks'].join(' / ')}</p>}
          <h2 tabIndex={-1} ref={headingRef} aria-label={`Task details: ${task.title}`}>
            {textEditing.canRename ? 'Task details' : task.title}
          </h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Close task details"><WorkspaceIcon name="close" /></button>
      </div>
      <TaskTextEditor task={task} editing={textEditing} />
      {children}
      <TaskCustomFieldEditor task={task} fields={customFields} editing={customFieldEditing} />
      {people.length > 0 &&
      onChangeTaskAssignee ? (
        <fieldset>
          <legend>Assignees <span className="sr">for {task.title}</span></legend>
          {people.map((person) => (
            <label key={person.id}>
              <input
                type="checkbox"
                checked={(task.assigneeIds ?? []).includes(
                  person.id,
                )}
                onChange={(event) =>
                  onChangeTaskAssignee(
                    task.id,
                    person.id,
                    event.target.checked,
                  )
                }
              />
              <span className="sr">Assignee </span>{person.name} <span className="sr">for {task.title}</span>
            </label>
          ))}
        </fieldset>
      ) : null}
      {tags.length > 0 && onChangeTaskTag ? (
        <fieldset>
          <legend>Tags <span className="sr">for {task.title}</span></legend>
          {tags.map((tag) => (
            <label key={tag.id}>
              <input
                type="checkbox"
                checked={(task.tagIds ?? []).includes(tag.id)}
                onChange={(event) =>
                  onChangeTaskTag(
                    task.id,
                    tag.id,
                    event.target.checked,
                  )
                }
              />
              <span className="sr">Tag </span>{tag.name} <span className="sr">for {task.title}</span>
            </label>
          ))}
        </fieldset>
      ) : null}
      <TaskChecklistEditor task={task} editing={taskChecklistEditing} />
      <SubtaskCreator task={task} editing={subtaskEditing} />
      <div key={`tools-${task.id}`} className="task-tools">
        {relationshipEditing.canCreate && (
          <details>
            <summary><WorkspaceIcon name="links" />Relationships <small>{relationshipEditing.relationshipsFor(task.id).length}</small></summary>
            <TaskRelationshipEditor task={task} editing={relationshipEditing} />
          </details>
        )}
        {(taskTimeEditing.canTrack || taskTimeEditing.canEstimate) && (
          <details>
            <summary><WorkspaceIcon name="history" />Time tracking
              <small>{task.timerStartedAt ? 'Running' : `${tracked} min`}</small>
            </summary>
            <div className="time-tools">
              <TaskTimeEditor task={task} editing={taskTimeEditing} />
            </div>
          </details>
        )}
        {onAddTaskAttachment && onDeleteTaskAttachment && (
          <details>
            <summary><WorkspaceIcon name="clip" />Attachments <small>{task.attachments?.length ?? 0}</small></summary>
            <div className="file-tools">
              <TaskAttachments task={task} onAddTaskAttachment={onAddTaskAttachment} onDeleteTaskAttachment={onDeleteTaskAttachment} reportError={reportError} />
            </div>
          </details>
        )}
        {(onChangeTaskRecurrence || onChangeTaskList || onChangeTaskProject) && (
          <details>
            <summary><WorkspaceIcon name="folder" />Location and recurrence</summary>
            <div className="placement-tools">
              <TaskRecurrenceEditor task={task} onChangeTaskRecurrence={onChangeTaskRecurrence} reportError={reportError} />
              {onChangeTaskList ? (
                <>
                  <label htmlFor={`task-list-${task.id}`}>
                    List <span className="sr">for {task.title}</span>
                  </label>
                  <select
                    id={`task-list-${task.id}`}
                    value={task.listId ?? ''}
                    onChange={(event) =>
                      onChangeTaskList(
                        task.id,
                        event.target.value || null,
                      )
                    }
                  >
                    <option value="">No list</option>
                    {lists.map((list) => (
                      <option key={list.id} value={list.id}>
                        {list.name}
                      </option>
                    ))}
                  </select>
                </>
              ) : null}

              {onChangeTaskProject ? (
                <>
                  <label htmlFor={`task-project-${task.id}`}>
                    Project <span className="sr">for {task.title}</span>
                  </label>
                  <select
                    id={`task-project-${task.id}`}
                    value={task.projectId}
                    onChange={(event) =>
                      onChangeTaskProject(
                        task.id,
                        event.target.value,
                      )
                    }
                  >
                    {activeProjects.map((candidateProject) => (
                      <option
                        key={candidateProject.id}
                        value={candidateProject.id}
                      >
                        {candidateProject.name}
                      </option>
                    ))}
                  </select>
                </>
              ) : null}
            </div>
          </details>
        )}
      </div>
    </aside>
  )
}
