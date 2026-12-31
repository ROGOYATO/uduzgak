import { useId, useRef, useState } from 'react'
import type { DragEvent, ReactNode } from 'react'
import { maxTitle } from '../shared/task-list.mjs'
import type { Status, Task, TaskEdit } from '../shared/task-list.mjs'
import { dueDate } from './format'
import { Icon } from './icons'

export const columns: Array<{ status: Status; name: string }> = [
  { status: 'todo', name: 'To do' }, { status: 'doing', name: 'Doing' }, { status: 'done', name: 'Done' },
]
const dragType = 'application/x-uduzgak-task'

/** Saves a change and returns the ID of the changed task, or nothing when it failed. */
export type Edit = (edit: TaskEdit) => Promise<string | undefined>
export interface TaskViewProps { editable: boolean; edit: Edit; open: (task: Task) => void }

export function Tags({ task }: { task: Task }) {
  const due = task.due ? dueDate(task.due) : undefined
  const late = due?.late && task.status !== 'done'
  return <span className="tags">
    {task.priority && <span data-priority={task.priority}><Icon name="flag" />{task.priority === 'high' ? 'High' : 'Low'}</span>}
    {due && <span data-late={late}><Icon name="date" />{late && 'Late, '}{due.label}</span>}
    {task.assignee && <span>@{task.assignee}</span>}
    {task.note && <span title="Has a note"><Icon name="note" /><span className="hidden">Has a note</span></span>}
  </span>
}

export function dragSource(task: Task, editable: boolean) {
  return {
    draggable: editable,
    onDragStart(event: DragEvent) {
      event.dataTransfer.setData(dragType, task.id)
      event.dataTransfer.effectAllowed = 'move'
    },
  }
}

export function dropTarget(drop: (id: string) => void) {
  return {
    onDragOver(event: DragEvent<HTMLElement>) {
      if (!event.dataTransfer.types.includes(dragType)) {return}
      event.preventDefault()
      event.currentTarget.dataset.drop = 'true'
    },
    onDragLeave(event: DragEvent<HTMLElement>) {delete event.currentTarget.dataset.drop},
    onDrop(event: DragEvent<HTMLElement>) {
      const id = event.dataTransfer.getData(dragType)
      delete event.currentTarget.dataset.drop
      if (!id) {return}
      event.preventDefault()
      event.stopPropagation()
      drop(id)
    },
  }
}

/** A button that turns into a field. Enter adds a task and, unless it is for one only, waits for the next. Clicking elsewhere adds it too. */
export function QuickAdd({ label, add, one = false, hint, children }: { label: string; one?: boolean; hint?: ReactNode; add: (title: string) => Promise<string | undefined>; children?: ReactNode }) {
  const [title, setTitle] = useState<string>()
  const hintId = useId()
  const form = useRef<HTMLFormElement>(null)
  if (title === undefined) {
    return <button type="button" className="quiet quick-add" aria-label={label} title={label} onClick={() => setTitle('')}><Icon name="plus" />{children}</button>
  }
  function save(next?: string) {
    const text = title?.trim()
    setTitle(next)
    if (text) {void add(text).then(added => {
      if (!added) {setTitle(text)}
      // The new task pushes the field down, so keep it in view.
      requestAnimationFrame(() => form.current?.scrollIntoView({ block: 'nearest' }))
    })}
  }
  return <form ref={form} className="quick-add-form" onSubmit={event => {
    event.preventDefault()
    if (title.trim()) {save(one ? undefined : '')}
  }}>
    <input aria-label={label} aria-describedby={hint ? hintId : undefined} placeholder="New task" autoFocus maxLength={maxTitle} autoComplete="off" value={title} onChange={event => setTitle(event.target.value)}
      onKeyDown={event => {if (event.key === 'Escape') {setTitle(undefined)}}}
      onBlur={event => {if (document.activeElement !== event.target) {save()}}} />
    {hint && <small id={hintId}>{hint}</small>}
  </form>
}
