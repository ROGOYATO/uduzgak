import type { Task, TaskRecurrenceRule } from './domain/task'
import { errorMessage } from './workspace-ui-error'

export interface TaskRecurrenceCommands {
  onChangeTaskRecurrence?: (taskId: string, recurrence: TaskRecurrenceRule | null) => void | boolean
}

interface TaskRecurrenceEditorProps extends TaskRecurrenceCommands {
  task: Task
  reportError: (message: string | null) => void
}

export function TaskRecurrenceEditor({ task, onChangeTaskRecurrence, reportError }: TaskRecurrenceEditorProps) {
  if (!onChangeTaskRecurrence) {return null}
  const recurrence = task.recurrence

  function save(next: TaskRecurrenceRule | null) {
    try {
      if (onChangeTaskRecurrence?.(task.id, next) === false) {return}
      reportError(null)
    } catch (error) {
      reportError(errorMessage(error))
    }
  }

  return (
    <>
      <label htmlFor={`task-recurrence-${task.id}`}>Recurrence<span className="sr"> for {task.title}</span></label>
      <select
        id={`task-recurrence-${task.id}`}
        value={recurrence?.unit ?? ''}
        onChange={event => {
          const unit = event.target.value
          if (unit === '') {save(null)}
          else if (unit === 'day' || unit === 'week' || unit === 'month') {
            save({ unit, interval: recurrence?.interval ?? 1 })
          }
        }}
      >
        <option value="">No recurrence</option>
        <option value="day">Daily</option>
        <option value="week">Weekly</option>
        <option value="month">Monthly</option>
      </select>
      {recurrence ? (
        <>
          <label htmlFor={`task-recurrence-interval-${task.id}`}>Recurrence interval<span className="sr"> for {task.title}</span></label>
          <input id={`task-recurrence-interval-${task.id}`} type="number" min="1" step="1"
            value={recurrence.interval}
            onChange={event => save({ unit: recurrence.unit, interval: Number(event.target.value) })} />
        </>
      ) : null}
    </>
  )
}
