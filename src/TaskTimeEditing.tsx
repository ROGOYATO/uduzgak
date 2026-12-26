import { useState } from 'react'
import { getTaskTrackedMinutes } from './domain/task'
import type { Task } from './domain/task'
import { errorMessage } from './workspace-ui-error'

function formatTrackedMinutes(minutes: number): string {
  return Number.isInteger(minutes) ? String(minutes) : String(Math.round(minutes * 100) / 100)
}

export interface TaskTimeCommands {
  onChangeTaskTimeEstimate?: (taskId: string, estimateMinutes: number | null) => void | boolean
  onAddTaskTrackedMinutes?: (taskId: string, minutes: number) => void | boolean
  onStartTaskTimer?: (taskId: string) => void | boolean
  onStopTaskTimer?: (taskId: string) => void | boolean
  onDeleteTaskTimeEntry?: (taskId: string, entryId: string) => void | boolean
}

export function useTaskTimeEditing(commands: TaskTimeCommands, reportError: (message: string | null) => void) {
  const [drafts, setDrafts] = useState<Record<string, string>>({})

  function run(command: () => void | boolean, accepted?: () => void) {
    try {
      if (command() === false) {return}
      accepted?.()
      reportError(null)
    } catch (error) {
      reportError(errorMessage(error))
    }
  }

  function value(taskId: string) {
    return drafts[taskId] ?? ''
  }

  function change(taskId: string, next: string) {
    setDrafts(current => ({ ...current, [taskId]: next }))
  }

  return {
    canEstimate: !!commands.onChangeTaskTimeEstimate,
    canTrack: !!(commands.onAddTaskTrackedMinutes && commands.onStartTaskTimer && commands.onStopTaskTimer && commands.onDeleteTaskTimeEntry),
    value,
    change,
    estimate: (taskId: string, raw: string) => run(() => commands.onChangeTaskTimeEstimate?.(taskId, raw === '' ? null : Number(raw))),
    add: (taskId: string) => run(() => commands.onAddTaskTrackedMinutes?.(taskId, Number(value(taskId))), () => change(taskId, '')),
    start: (taskId: string) => run(() => commands.onStartTaskTimer?.(taskId)),
    stop: (taskId: string) => run(() => commands.onStopTaskTimer?.(taskId)),
    remove: (taskId: string, entryId: string) => run(() => commands.onDeleteTaskTimeEntry?.(taskId, entryId)),
  }
}

type Editing = ReturnType<typeof useTaskTimeEditing>

export function TaskTimeEditor({ task, editing }: { task: Task; editing: Editing }) {
  return (
    <>
      {editing.canEstimate ? (
        <>
          <label htmlFor={`task-time-estimate-${task.id}`}>Time estimate (minutes) <span className="sr">for {task.title}</span></label>
          <input id={`task-time-estimate-${task.id}`} type="number" min={1} step={1}
            value={task.estimateMinutes ?? ''} onChange={event => editing.estimate(task.id, event.target.value)} />
        </>
      ) : null}
      {editing.canTrack ? (
        <>
          <p>Tracked time for {task.title}: {' '}{formatTrackedMinutes(getTaskTrackedMinutes(task))} minutes</p>
          <label htmlFor={`task-tracked-minutes-${task.id}`}>Add tracked minutes <span className="sr">for {task.title}</span></label>
          <input id={`task-tracked-minutes-${task.id}`} type="number" min={1} step={1}
            value={editing.value(task.id)} onChange={event => editing.change(task.id, event.target.value)} />
          <button type="button" aria-label={`Add tracked time for ${task.title}`} onClick={() => editing.add(task.id)}>Add tracked time</button>
          {task.timerStartedAt === undefined ? (
            <button type="button" aria-label={`Start timer for ${task.title}`} onClick={() => editing.start(task.id)}>Start timer</button>
          ) : (
            <>
              <p>Timer running for {task.title} since {task.timerStartedAt}</p>
              <button type="button" aria-label={`Stop timer for ${task.title}`} onClick={() => editing.stop(task.id)}>Stop timer</button>
            </>
          )}
          {task.timeEntries?.length ? (
            <ul aria-label={`Time entries for ${task.title}`}>
              {task.timeEntries.map((entry, index) => (
                <li key={entry.id}>
                  {formatTrackedMinutes(entry.durationMs / 60_000)} minutes
                  <button type="button" aria-label={`Delete time entry ${index + 1} for ${task.title}`}
                    onClick={() => editing.remove(task.id, entry.id)}>Delete time entry</button>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : null}
    </>
  )
}
