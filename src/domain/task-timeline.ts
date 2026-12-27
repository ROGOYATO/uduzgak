import type { TaskCalendarSection } from './task-calendar'
import type { Task } from './task'

export interface TaskTimelineItem {
  task: Task
  dueDateLabel: string
}

export function timelineBounds(tasks: ReadonlyArray<Task>) {
  let start: string | undefined
  let end: string | undefined
  for (const task of tasks) {
    const finish = task.dueDate ?? task.startDate
    if (!finish) {continue}
    const first = task.startDate && task.startDate < finish ? task.startDate : finish
    if (!start || first < start) {start = first}
    if (!end || finish > end) {end = finish}
  }
  return { start, end }
}

export function createTaskTimelineItems(days: ReadonlyArray<TaskCalendarSection>): Array<TaskTimelineItem> {
  const items: Array<TaskTimelineItem> = []
  for (const day of days) {
    for (const task of day.tasks) {
      items.push({ task, dueDateLabel: day.label })
    }
  }
  return items
}
