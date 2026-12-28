import { useState } from 'react'
import type { TaskWorkItemCommands } from './TaskWorkItem'
import type { Task } from './domain/task'
import type { GanttInteraction } from './GanttInteraction'

export function GanttScheduleEditor({
  task, gantt, onChangeTaskMilestone, onCaptureTaskGanttBaseline, onChangeTaskStartDate, onChangeTaskDueDate,
}: Pick<TaskWorkItemCommands, 'onChangeTaskStartDate' | 'onChangeTaskDueDate'> & {
  task: Task
  gantt: GanttInteraction
  onChangeTaskMilestone?: (taskId: string, isMilestone: boolean) => void
  onCaptureTaskGanttBaseline?: (taskId: string) => void
}) {
  const savedStart = task.startDate ?? ''
  const savedDue = task.dueDate ?? ''
  const [draft, setDraft] = useState({ savedStart, savedDue, start: savedStart, due: savedDue })
  if (draft.savedStart !== savedStart || draft.savedDue !== savedDue) {
    setDraft({ savedStart, savedDue, start: savedStart, due: savedDue })
  }
  const { start, due } = draft
  const milestoneAction = task.isMilestone ? 'Unmark milestone' : 'Mark milestone'
  function applyDates() {
    if (start && due) {
      gantt.applySchedule(task.id, start, due)
      return
    }
    // Clear the opposite endpoint first so a new single date can cross the old range.
    if (!start && savedStart && onChangeTaskStartDate?.(task.id, null) === false) {return}
    if (!due && savedDue && onChangeTaskDueDate?.(task.id, null) === false) {return}
    if (start && start !== savedStart) {onChangeTaskStartDate?.(task.id, start)}
    if (due && due !== savedDue) {onChangeTaskDueDate?.(task.id, due)}
  }
  return (
    <div className="gantt-schedule-editor">
      {gantt.canSchedule ? (
        <>
          <label>Start date<input type="date" aria-label={`Start date for ${task.title}`} value={start} onChange={event => setDraft({ ...draft, start: event.target.value })} /></label>
          <label>Due date<input type="date" aria-label={`Due date for ${task.title}`} value={due} onChange={event => setDraft({ ...draft, due: event.target.value })} /></label>
          <button type="button" className="apply-dates" aria-label={`Apply dates for ${task.title}`}
            disabled={start === savedStart && due === savedDue} onClick={applyDates}>Apply dates</button>
        </>
      ) : null}
      {onChangeTaskMilestone ? (
        <button type="button" aria-label={`${milestoneAction} ${task.title}`}
          onClick={() => onChangeTaskMilestone(task.id, !task.isMilestone)}>
          {milestoneAction}
        </button>
      ) : null}
      {onCaptureTaskGanttBaseline ? (
        <button type="button" disabled={!task.startDate || !task.dueDate}
          aria-label={`Capture baseline for ${task.title}`}
          onClick={() => onCaptureTaskGanttBaseline(task.id)}>Capture baseline</button>
      ) : null}
    </div>
  )
}
