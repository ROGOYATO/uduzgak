import type { ReactNode } from 'react'
import { WorkspaceIcon } from './WorkspaceIcon'
import { useTaskMenu } from './useTaskMenu'

interface FieldProps {
  label: string
  value: string
  status?: string
  priority?: string
  children: (close: () => void) => ReactNode
}

export function TaskFieldMenu({ label, value, status, priority, children }: FieldProps) {
  const { open, trigger, panel, toggle, close } = useTaskMenu()
  return (
    <>
      <button type="button" ref={trigger} aria-label={`${label}, ${value}`} aria-expanded={open} onClick={toggle}
        className={status || priority ? 'task-tag field-trigger' : 'date-trigger field-trigger'}
        data-status={status} data-priority={priority}>
        {!status && !priority && <WorkspaceIcon name="calendar" />}{value}
      </button>
      {open && (
        <div ref={panel} className="task-action-options field-options" role="group" aria-label={label}>
          {children(() => close(true))}
        </div>
      )}
    </>
  )
}

export function DueDateMenu({ id, title, date, onChange }: {
  id: string
  title: string
  date?: string
  onChange: (id: string, date: string | null) => boolean | void
}) {
  return (
    <TaskFieldMenu label={`Change due date for ${title}`} value={date ?? 'No due date'}>
      {close => (
        <form onSubmit={event => {
          event.preventDefault()
          const value = new FormData(event.currentTarget).get('dueDate')
          if (typeof value === 'string' && value && onChange(id, value) !== false) {close()}
        }}>
          <label>Due date<input name="dueDate" type="date" aria-label={`Schedule ${title}`} defaultValue={date} required autoFocus /></label>
          <div>
            {date && <button type="button" onClick={() => {if (onChange(id, null) !== false) {close()}}}>Clear</button>}
            <button type="submit">Apply</button>
          </div>
        </form>
      )}
    </TaskFieldMenu>
  )
}
