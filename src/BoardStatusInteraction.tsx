import { useLayoutEffect, useRef, useState } from 'react'

import type { DragEvent, ReactNode } from 'react'

import type { TaskStatusTransition } from './application/task-status-transition'
import type { Task, TaskStatus } from './domain/task'
import { errorMessage } from './workspace-ui-error'

export const boardDragType = 'application/x-uduzgak-board-task'
const labels: Record<TaskStatus, string> = { todo: 'To do', doing: 'Doing', done: 'Done' }

export const boardStatusLabel = (status: TaskStatus) => labels[status]

export function isNode(target: EventTarget | null): target is Node {
  return target !== null && 'nodeType' in target
}

type ChangeStatus = (taskId: string, status: TaskStatus) => TaskStatusTransition | undefined

interface PendingUndo {
  fromSelector?: boolean
  taskId: string
  title: string
  previousStatus: TaskStatus
  reversal: NonNullable<TaskStatusTransition['undo']>
}

export function useBoardStatusInteraction(tasks: Array<Task>, changeStatus?: ChangeStatus) {
  const [message, setMessage] = useState('')
  const [pendingUndo, setPendingUndo] = useState<PendingUndo | null>(null)
  const undo = pendingUndo?.reversal.available() ? pendingUndo : null
  const pendingFocus = useRef<string | null>(null)

  useLayoutEffect(() => {
    if (pendingFocus.current === null) {return}
    const target = document.getElementById(`task-status-${pendingFocus.current}`)
      ?? document.getElementById('task-search')
      ?? document.getElementById('workspace-content')
    pendingFocus.current = null
    target?.focus()
  })

  function move(task: Task, status: TaskStatus, source: 'drop' | 'button', keyboard = false) {
    if (task.status === status) {
      setMessage(`${task.title} is already in ${labels[status]}`)
      return
    }
    if (!changeStatus) {return}
    const result = changeStatus(task.id, status)
    if (!result) {
      setMessage(`Could not move ${task.title}`)
      return
    }
    setPendingUndo(result.undo ? {
      taskId: task.id,
      title: task.title,
      previousStatus: task.status,
      reversal: result.undo,
    } : null)
    setMessage(result.status !== status
      ? `${task.title} status is ${labels[result.status]} after automation`
      : source === 'drop'
        ? `Moved ${task.title} into ${status}`
        : `Moved ${task.title} to ${labels[status]}`)
    if (keyboard) {pendingFocus.current = task.id}
  }

  const dragged = useRef<Task | null>(null)
  const highlighted = useRef<HTMLElement | null>(null)

  function startDrag(event: DragEvent, task: Task) {
    dragged.current = task
    event.dataTransfer.setData(boardDragType, task.id)
    event.dataTransfer.effectAllowed = 'move'
  }

  function highlight(target: HTMLElement | null) {
    if (highlighted.current === target) {return}
    highlighted.current?.classList.remove('is-drop-target')
    target?.classList.add('is-drop-target')
    highlighted.current = target
  }

  function dragOver(event: DragEvent<HTMLLIElement>, projectId: string, status: TaskStatus) {
    event.preventDefault()
    const task = dragged.current
    highlight(task?.projectId === projectId && task.status !== status ? event.currentTarget : null)
  }

  function dragLeave(event: DragEvent<HTMLLIElement>) {
    if (highlighted.current !== event.currentTarget) {return}
    const next = event.relatedTarget
    if (isNode(next) && event.currentTarget.contains(next)) {return}
    highlight(null)
  }

  function endDrag() {
    highlight(null)
    dragged.current = null
  }

  function drop(event: DragEvent, projectId: string, status: TaskStatus) {
    event.preventDefault()
    endDrag()
    const id = event.dataTransfer.getData(boardDragType)
    if (!id) {
      setMessage('No task selected for Board drop')
      return
    }
    const task = tasks.find(candidate => candidate.id === id)
    if (!task) {
      setMessage('Task is no longer available for Board drop')
      return
    }
    if (task.projectId !== projectId) {
      setMessage('Cannot move tasks between project boards')
      return
    }
    move(task, status, 'drop')
  }

  function restore(keyboard: boolean) {
    if (!undo) {return}
    try {
      const restored = undo.reversal.restore()
      setPendingUndo(null)
      if (!restored) {
        setMessage('Board status change is no longer available to undo')
        return
      }
      setMessage(`Restored ${undo.title} to ${labels[undo.previousStatus]}`)
      if (keyboard) {pendingFocus.current = undo.taskId}
    } catch (error) {
      setMessage(`Could not undo the move of ${undo.title}. ${errorMessage(error)}`)
    }
  }

  function select(taskId: string, status: TaskStatus, restoreFocus = false) {
    const task = tasks.find(item => item.id === taskId)
    const result = changeStatus?.(taskId, status)
    if (restoreFocus && result) {pendingFocus.current = taskId}
    if (result) {
      setMessage('')
      setPendingUndo(task && result.undo ? {
        taskId, title: task.title, previousStatus: task.status, reversal: result.undo, fromSelector: true,
      } : null)
    }
  }

  return { message, setMessage, undo, clearUndo: () => setPendingUndo(null), move, startDrag, dragOver, dragLeave, endDrag, drop, restore, select }
}

type Interaction = ReturnType<typeof useBoardStatusInteraction>

export function BoardStatusFeedback({ interaction, showUndo }: {
  interaction: Interaction
  showUndo: boolean
}) {
  const { message, undo, restore, setMessage } = interaction
  return (
    <>
      <p role="status" aria-label="Board drag result" aria-live="polite" aria-atomic="true">{message}</p>
      {message ? (
        <button type="button" aria-label="Dismiss Board status message" onClick={() => setMessage('')}>×</button>
      ) : null}
      {undo?.fromSelector && <>
        <span role="status">Status changed · {undo.title}</span>
        <button type="button" aria-label="Dismiss status change" onClick={interaction.clearUndo}>×</button>
      </>}
      {undo && (showUndo || undo.fromSelector) ? (
        <button
          type="button"
          aria-label={undo.fromSelector ? 'Undo task status change' : 'Undo Board status change'}
          title={`Undo status change for ${undo.title} to ${labels[undo.previousStatus]}`}
          onClick={event => restore(event.detail === 0)}
        >Undo</button>
      ) : null}
    </>
  )
}

export function BoardStatusActions({ task, interaction }: { task: Task; interaction: Interaction }) {
  const quickTransitions: Array<TaskStatus> = task.status === 'todo'
    ? ['doing', 'done']
    : task.status === 'doing' ? ['done', 'todo'] : ['doing', 'todo']

  return (
    <div className="task-board-actions" role="group" aria-label={`Board status actions for ${task.title}`} aria-describedby={`board-keyboard-help-${task.projectId}`}>
      {quickTransitions.map(status => {
        const direct = (task.status === 'todo' && status === 'done') || (task.status === 'done' && status === 'todo')
        return (
          <button key={status} type="button"
            aria-label={`Move ${task.title}${direct ? ' directly' : ''} to ${labels[status]}`}
            onClick={event => interaction.move(task, status, 'button', event.detail === 0)}>
            To {labels[status]}
          </button>
        )
      })}
    </div>
  )
}

export function BoardColumn({ projectId, status, count, interaction, children }: {
  projectId: string
  status: TaskStatus
  count: number
  children: ReactNode
  interaction: Interaction
}) {
  const label = labels[status]
  return (
    <li
      className="task-board-column"
      aria-describedby={`board-keyboard-help-${projectId}`}
      aria-label={`Drop task into ${label}`}
      onDragOver={event => interaction.dragOver(event, projectId, status)}
      onDragLeave={interaction.dragLeave}
      onDrop={event => interaction.drop(event, projectId, status)}
    >
      <div className="task-board-heading" role="group" aria-label={`${label} Board column`}>
        <h3>{label}</h3>
        <span>{count} {count === 1 ? 'task' : 'tasks'}</span>
        {count === 0 ? <small>Drop a task here</small> : null}
      </div>
      <ul className="task-board-stack" aria-label={`${label} tasks`}>{children}</ul>
    </li>
  )
}
