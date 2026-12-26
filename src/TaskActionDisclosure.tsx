import type { Ref } from 'react'
import { WorkspaceIcon } from './WorkspaceIcon'
import { useTaskMenu } from './useTaskMenu'
import type { TaskMenuHandle } from './useTaskMenu'
import type { Task } from './domain/task'
import type { WorkspaceTemplateCommands } from './WorkspaceTemplates'
import { errorMessage } from './workspace-ui-error'

export interface TaskActionCommands extends Pick<WorkspaceTemplateCommands, 'onSaveTaskTemplate'> {
  onDuplicateTask?: (taskId: string) => void | boolean
  onArchiveTask?: (taskId: string) => void | boolean
  onDeleteTask?: (taskId: string) => void | boolean
}

export interface QuickActions {
  menuRef?: Ref<TaskMenuHandle>
  onInspect?: () => void
  onRename?: () => void
}

interface TaskActionDisclosureProps extends TaskActionCommands, QuickActions {
  task: Task
  onTaskRemoved: (taskId: string) => void
  reportError: (message: string | null) => void
}

export function TaskActionDisclosure({
  task, onDuplicateTask, onSaveTaskTemplate, onArchiveTask, onDeleteTask,
  onTaskRemoved, reportError, menuRef, onInspect, onRename,
}: TaskActionDisclosureProps) {
  const { open, trigger, panel, toggle, close } = useTaskMenu(menuRef)
  if (!onInspect && !onRename && !onDuplicateTask && !onSaveTaskTemplate && !onArchiveTask && !onDeleteTask) {return null}

  function run(action: () => void | boolean, removesTask = false) {
    try {
      if (action() === false) {return}
      reportError(null)
      if (removesTask) {
        close()
        onTaskRemoved(task.id)
      } else {close(true)}
    } catch (error) {
      reportError(errorMessage(error))
    }
  }

  return (
    <div className="task-action-disclosure" onKeyDown={event => {
      if (open && event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        close(true)
      }
    }}>
      <button type="button" ref={trigger} className="task-action-trigger"
        aria-label={`Task actions for ${task.title}`} aria-expanded={open}
        aria-controls={open ? `task-actions-${task.id}` : undefined}
        onClick={toggle}><WorkspaceIcon name="more" /></button>
      {open ? (
        <div ref={panel} className="task-action-options" id={`task-actions-${task.id}`} role="group" aria-label={`Actions for ${task.title}`}>
          {onInspect && <button type="button" onClick={() => {close(); onInspect()}}><WorkspaceIcon name="panel" />Open details</button>}
          {onRename && <button type="button" onClick={() => {close(); onRename()}}><WorkspaceIcon name="pencil" />Rename</button>}
          {onDuplicateTask ? (
            <button type="button" aria-label={`Duplicate task ${task.title}`}
              onClick={() => run(() => onDuplicateTask(task.id))}><WorkspaceIcon name="copy" />Duplicate</button>
          ) : null}
          {onSaveTaskTemplate ? (
            <button type="button" aria-label={`Save task as template ${task.title}`}
              onClick={() => run(() => onSaveTaskTemplate(task.id, task.title))}><WorkspaceIcon name="list" />Save as template</button>
          ) : null}
          {onArchiveTask ? (
            <button type="button" aria-label={`Archive task ${task.title}`}
              onClick={() => run(() => onArchiveTask(task.id), true)}><WorkspaceIcon name="archive" />Archive</button>
          ) : null}
          {onDeleteTask ? (
            <button type="button" className="task-action-destructive" aria-label={`Delete task ${task.title}`}
              onClick={() => run(() => onDeleteTask(task.id), true)}><WorkspaceIcon name="trash" />Delete</button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
