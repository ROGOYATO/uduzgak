import { WorkspaceIcon } from './WorkspaceIcon'
import { useRef, useState } from 'react'
import type { Task } from './domain/task'
import type { WorkspaceTemplateCommands } from './WorkspaceTemplates'
import { errorMessage } from './workspace-ui-error'

export interface TaskActionCommands extends Pick<WorkspaceTemplateCommands, 'onSaveTaskTemplate'> {
  onDuplicateTask?: (taskId: string) => void | boolean
  onArchiveTask?: (taskId: string) => void | boolean
  onDeleteTask?: (taskId: string) => void | boolean
}

interface TaskActionDisclosureProps extends TaskActionCommands {
  task: Task
  onTaskRemoved: (taskId: string) => void
  reportError: (message: string | null) => void
}

export function TaskActionDisclosure({
  task, onDuplicateTask, onSaveTaskTemplate, onArchiveTask, onDeleteTask,
  onTaskRemoved, reportError,
}: TaskActionDisclosureProps) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  if (!onDuplicateTask && !onSaveTaskTemplate && !onArchiveTask && !onDeleteTask) {return null}

  function close() {
    setOpen(false)
    trigger.current?.focus()
  }

  function run(action: () => void | boolean, removesTask = false) {
    try {
      if (action() === false) {return}
      reportError(null)
      if (removesTask) {
        setOpen(false)
        onTaskRemoved(task.id)
      } else {close()}
    } catch (error) {
      reportError(errorMessage(error))
    }
  }

  return (
    <div className="task-action-disclosure" onKeyDown={event => {
      if (open && event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        close()
      }
    }}>
      <button type="button" ref={trigger} className="task-action-trigger"
        aria-label={`Task actions for ${task.title}`} aria-expanded={open}
        aria-controls={open ? `task-actions-${task.id}` : undefined}
        onClick={() => setOpen(value => !value)}><WorkspaceIcon name="more" /></button>
      {open ? (
        <div className="task-action-options" id={`task-actions-${task.id}`} role="group" aria-label={`Actions for ${task.title}`}>
          {onDuplicateTask ? (
            <button type="button" aria-label={`Duplicate task ${task.title}`}
              onClick={() => run(() => onDuplicateTask(task.id))}>Duplicate</button>
          ) : null}
          {onSaveTaskTemplate ? (
            <button type="button" aria-label={`Save task as template ${task.title}`}
              onClick={() => run(() => onSaveTaskTemplate(task.id, task.title))}>Save as template</button>
          ) : null}
          {onArchiveTask ? (
            <button type="button" aria-label={`Archive task ${task.title}`}
              onClick={() => run(() => onArchiveTask(task.id), true)}>Archive</button>
          ) : null}
          {onDeleteTask ? (
            <button type="button" className="task-action-destructive" aria-label={`Delete task ${task.title}`}
              onClick={() => run(() => onDeleteTask(task.id), true)}>Delete</button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
