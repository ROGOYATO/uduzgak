import type { Task } from './task'

export interface TaskCalendarSection {
  key: string
  label: string
  total?: number
  tasks: Array<Task>
}

export function createTaskCalendarSections(
  tasks: Array<Task>,
  from = 0,
  to = tasks.length,
): Array<TaskCalendarSection> {
  const dated = new Map<string, Array<Task>>()
  const undated: Array<Task> = []

  for (const task of tasks) {
    if (task.dueDate === undefined) {
      undated.push(task)
      continue
    }

    const section = dated.get(task.dueDate) ?? []
    section.push(task)
    dated.set(task.dueDate, section)
  }

  const sections = [...dated.keys()]
    .sort()
    .map((dueDate) => ({
      key: dueDate,
      label: dueDate,
      tasks: dated.get(dueDate) ?? [],
    }))

  if (undated.length > 0) {
    sections.push({
      key: 'undated',
      label: 'No due date',
      tasks: undated,
    })
  }

  if (from === 0 && to === tasks.length) {return sections}
  let offset = 0
  const page: Array<TaskCalendarSection> = []
  for (const section of sections) {
    const first = offset
    offset += section.tasks.length
    if (offset <= from) {continue}
    if (first >= to) {break}
    page.push({ ...section, total: section.tasks.length, tasks: section.tasks.slice(Math.max(0, from - first), to - first) })
  }
  return page
}
