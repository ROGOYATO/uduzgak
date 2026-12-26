import type { Ref } from 'react'
import { WorkspaceIcon } from './WorkspaceIcon'
import { useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import type { Task } from './domain/task'
import type { WorkspaceTemplateCommands } from './WorkspaceTemplates'
import { errorMessage } from './workspace-ui-error'

export interface TaskActionCommands extends Pick<WorkspaceTemplateCommands, 'onSaveTaskTemplate'> {
  onDuplicateTask?: (taskId: string) => void | boolean
  onArchiveTask?: (taskId: string) => void | boolean
  onDeleteTask?: (taskId: string) => void | boolean
}

export interface TaskMenuHandle {
  openAt: (x: number, y: number) => void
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
  const [anchor, setAnchor] = useState<{ x: number, y: number, alignEnd?: boolean } | null>(null)
  const open = anchor !== null
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)

  useImperativeHandle(menuRef, () => ({
    openAt(x, y) {
      const rect = trigger.current?.getBoundingClientRect()
      setAnchor(!x && !y && rect ? { x: rect.left, y: rect.bottom } : { x, y })
    },
  }), [])

  useLayoutEffect(() => {
    const box = panel.current
    const container = box?.parentElement
    if (!anchor || !box || !container) {return}
    const { width, height } = box.getBoundingClientRect()
    const left = anchor.alignEnd ? anchor.x - width : anchor.x
    box.style.left = Math.max(8, Math.min(left, window.innerWidth - width - 8)) + 'px'
    box.style.top = Math.max(8, Math.min(anchor.y, window.innerHeight - height - 8)) + 'px'
    if (!anchor.alignEnd) {box.querySelector('button')?.focus({ preventScroll: true })}

    // A queued scroll event can arrive after the browser reveals the trigger.
    const initial = trigger.current?.getBoundingClientRect()
    function onScroll() {
      const current = trigger.current?.getBoundingClientRect()
      if (current?.top !== initial?.top || current?.left !== initial?.left) {setAnchor(null)}
    }
    function dismiss(event: Event) {
      if (container && !event.composedPath().includes(container)) {setAnchor(null)}
    }
    document.addEventListener('pointerdown', dismiss, true)
    document.addEventListener('focusin', dismiss)
    document.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', dismiss)
    return () => {
      document.removeEventListener('pointerdown', dismiss, true)
      document.removeEventListener('focusin', dismiss)
      document.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', dismiss)
    }
  }, [anchor])

  if (!onInspect && !onRename && !onDuplicateTask && !onSaveTaskTemplate && !onArchiveTask && !onDeleteTask) {return null}

  function close() {
    setAnchor(null)
    trigger.current?.focus()
  }

  function run(action: () => void | boolean, removesTask = false) {
    try {
      if (action() === false) {return}
      reportError(null)
      if (removesTask) {
        setAnchor(null)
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
        onClick={event => {
          const rect = event.currentTarget.getBoundingClientRect()
          setAnchor(open ? null : { x: rect.right, y: rect.bottom + 4, alignEnd: true })
        }}><WorkspaceIcon name="more" /></button>
      {open ? (
        <div ref={panel} className="task-action-options" id={`task-actions-${task.id}`} role="group" aria-label={`Actions for ${task.title}`}>
          {onInspect && <button type="button" onClick={() => {setAnchor(null); onInspect()}}><WorkspaceIcon name="panel" />Open details</button>}
          {onRename && <button type="button" onClick={() => {setAnchor(null); onRename()}}><WorkspaceIcon name="pencil" />Rename</button>}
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
