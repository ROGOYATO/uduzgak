import type { Project } from './project'
import type { Task } from './task'
import { createTaskBoardColumns } from './task-board'
import type { TaskBoardColumn } from './task-board'
import { createTaskCalendarSections } from './task-calendar'
import type { TaskCalendarSection } from './task-calendar'
import { groupTasks } from './task-group'
import type { TaskGroup, TaskGroupBucket } from './task-group'
import type { TaskList } from './task-list'
import { createTaskTableRows } from './task-table'
import type { TaskTableRow } from './task-table'
import { createTaskTimelineItems, timelineBounds } from './task-timeline'
import type { TaskTimelineItem } from './task-timeline'
import type { TaskViewMode } from './view-preferences'
import { groupByProject } from './workspace-task-view-index'

export const taskPageSize = 100

interface TaskPageInput {
  mode: TaskViewMode
  group: TaskGroup
  matches: Array<Task>
  projects: ReadonlyArray<Project>
  listsByProject: ReadonlyMap<string, Array<TaskList>>
  calendarMonths?: ReadonlyMap<string, string>
  requestedPage: number
}

type TaskViewProjection =
  | { mode: 'table'; rows: Array<TaskTableRow> }
  | { mode: 'timeline'; items: Array<TaskTimelineItem>; start?: string; end?: string }
  | { mode: 'board'; columns: Array<TaskBoardColumn> }
  | { mode: 'calendar'; sections: Array<TaskCalendarSection> }
  | { mode: 'gantt'; scheduleTasks: Array<Task> }
  | { mode: 'list'; groups: Array<TaskGroupBucket> }

function projectView(mode: Exclude<TaskViewMode, 'gantt' | 'list' | 'timeline' | 'calendar'>, tasks: Array<Task>, lists: Array<TaskList>): TaskViewProjection {
  switch (mode) {
    case 'board':
      return { mode, columns: createTaskBoardColumns(tasks) }
    case 'table':
      return { mode, rows: createTaskTableRows(tasks, lists) }
  }
}

/** Count tasks across projects. A heading never consumes a page slot. */
export function createTaskPage({ mode, group, matches, projects, listsByProject, requestedPage, calendarMonths }: TaskPageInput) {
  const inRange = mode === 'calendar' && calendarMonths?.size
    ? matches.filter(task => {
      const month = calendarMonths.get(task.projectId)
      return !month || !task.dueDate || task.dueDate.startsWith(month)
    })
    : matches
  const pageCount = Math.max(1, Math.ceil(inRange.length / taskPageSize))
  const page = Math.min(Math.max(1, requestedPage), pageCount)
  const start = (page - 1) * taskPageSize
  const end = start + taskPageSize
  const byProject = groupByProject(inRange)
  let offset = 0
  const sections = projects.map(project => {
    const projectLists = listsByProject.get(project.id) ?? []
    const matched = byProject.get(project.id) ?? []
    const first = offset
    offset += matched.length
    if (mode === 'calendar' || mode === 'timeline') {
      const from = Math.max(0, start - first)
      const to = Math.min(matched.length, end - first)
      const days = from < to ? createTaskCalendarSections(matched, from, to) : []
      const tasks = days.flatMap(day => day.tasks)
      const projection: TaskViewProjection = mode === 'calendar'
        ? { mode, sections: days }
        : { mode, items: createTaskTimelineItems(days), ...timelineBounds(matched) }
      return { project, projectLists, tasks, onOtherPage: matched.length > 0 && !tasks.length, projection }
    }
    if (mode !== 'list') {
      const tasks = pageCount > 1
        ? matched.slice(Math.max(0, start - first), Math.max(0, end - first))
        : matched
      const projection: TaskViewProjection = mode === 'gantt'
        ? { mode, scheduleTasks: matched }
        : projectView(mode, tasks, projectLists)
      return { project, projectLists, tasks, onOtherPage: matched.length > 0 && tasks.length === 0, projection }
    }

    const groups: Array<TaskGroupBucket> = []
    if (first < end && offset > start) {
      let position = first
      for (const bucket of groupTasks(matched, group, projectLists)) {
        const from = Math.max(0, start - position)
        const to = Math.min(bucket.tasks.length, end - position)
        if (from < to) {groups.push({ ...bucket, tasks: bucket.tasks.slice(from, to) })}
        position += bucket.tasks.length
        if (position >= end) {break}
      }
    }
    const tasks = groups.flatMap(bucket => bucket.tasks)
    const projection: TaskViewProjection = { mode, groups }
    return { project, projectLists, tasks, onOtherPage: matched.length > 0 && tasks.length === 0, projection }
  })
  const visibleTasks = pageCount > 1 ? sections.flatMap(section => section.tasks) : inRange
  return { page, pageCount, pageTotal: inRange.length, sections, visibleTasks }
}
