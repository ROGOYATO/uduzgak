import { createTaskCalendarSections } from './task-calendar'
import type { Task } from './task'

export interface TaskTimelineItem {
  task: Task
  dueDateLabel: string
}

export function createTaskTimelineItems(tasks: Array<Task>): Array<TaskTimelineItem> {
  const items: Array<TaskTimelineItem> = []
  for (const day of createTaskCalendarSections(tasks)) {
    for (const task of day.tasks) {
      items.push({ task, dueDateLabel: day.label })
    }
  }
  return items
}
