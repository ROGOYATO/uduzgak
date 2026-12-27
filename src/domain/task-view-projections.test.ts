import { expect, it } from 'vitest'
import { createTask } from './task'
import type { TaskViewMode } from './view-preferences'
import { createTaskPage } from './task-view-projections'

function task(id: string, dueDate?: string) {
  const result = createTask({ id, projectId: 'project', title: id, now: '2026-10-19T08:00:00.000Z' })
  if (dueDate) {result.dueDate = dueDate}
  return result
}

const tasks = [task('second'), task('first', '2026-10-20')]

const project = { id: 'project', name: 'First', createdAt: tasks[0].createdAt }

function projectView(mode: TaskViewMode) {
  return createTaskPage({
    mode, group: 'none', matches: tasks, projects: [project],
    listsByProject: new Map(), requestedPage: 1,
  }).sections[0].projection
}

it('only projects the chosen mode while preserving its display order and headings', () => {
  const list = projectView('list')
  if (list.mode !== 'list') {throw new Error('Missing List projection')}
  expect(list.groups.flatMap(group => group.tasks)).toEqual(tasks)
  const board = projectView('board')
  if (board.mode !== 'board') {throw new Error('Missing Board projection')}
  expect(board.columns).toEqual([
    { key: 'todo', label: 'To do', tasks },
    { key: 'doing', label: 'Doing', tasks: [] },
    { key: 'done', label: 'Done', tasks: [] },
  ])
  const calendar = projectView('calendar')
  if (calendar.mode !== 'calendar') {throw new Error('Missing Calendar projection')}
  expect(calendar.sections).toEqual([
    { key: '2026-10-20', label: '2026-10-20', tasks: [tasks[1]] },
    { key: 'undated', label: 'No due date', tasks: [tasks[0]] },
  ])
  const gantt = projectView('gantt')
  if (gantt.mode !== 'gantt') {throw new Error('Missing Gantt projection')}
  expect(gantt).toEqual({ mode: 'gantt', scheduleTasks: tasks })
})

it('projects Timeline and Table in their native display order', () => {
  const timeline = projectView('timeline')
  if (timeline.mode !== 'timeline') {throw new Error('Missing Timeline projection')}
  expect(timeline.items.map(item => item.task.id)).toEqual(['first', 'second'])
  const table = projectView('table')
  if (table.mode !== 'table') {throw new Error('Missing Table projection')}
  expect(table.rows.map(row => [row.taskId, row.list])).toEqual([['second', 'No list'], ['first', 'No list']])
})

it('carries a group across pages and counts only tasks across project boundaries', () => {
  const second = { ...project, id: 'second' }
  const last = { ...task('last'), projectId: second.id }
  const done = { ...task('done'), status: 'done' as const }
  const open = Array.from({ length: 101 }, (_, i) => task(String(i)))
  const input = {
    projects: [project, second], listsByProject: new Map(),
    matches: [last, done, ...open], requestedPage: 1,
    mode: 'list' as const, group: 'status' as const,
  }
  const first = createTaskPage(input)
  expect(first.visibleTasks).toEqual(open.slice(0, 100))
  expect(first.sections[1].onOtherPage).toBe(true)
  const next = createTaskPage({ ...input, requestedPage: 3 })
  expect(next.page).toBe(2)
  expect(next.visibleTasks).toEqual([open[100], done, last])
  expect(next.sections[0].projection).toMatchObject({
    groups: [{ label: 'To do', tasks: [open[100]] }, { label: 'Done', tasks: [done] }],
  })
  expect(createTaskPage({ ...input, matches: [] }).sections.every(section => !section.onOtherPage)).toBe(true)
  const board = createTaskPage({ ...input, mode: 'board' })
  expect(board.visibleTasks).toEqual([done, ...open.slice(0, 99)])
  expect(board.sections[1].onOtherPage).toBe(true)
  const boardEnd = createTaskPage({ ...input, mode: 'board', requestedPage: 2 })
  expect(boardEnd.visibleTasks).toEqual([open[99], open[100], last])
  expect(boardEnd.sections[1].projection).toMatchObject({
    columns: [{ tasks: [last] }, { tasks: [] }, { tasks: [] }],
  })
  const tableEnd = createTaskPage({ ...input, mode: 'table', requestedPage: 2 })
  expect(tableEnd.visibleTasks).toEqual([open[99], open[100], last])
  expect(tableEnd.sections[1].projection).toMatchObject({ mode: 'table', rows: [{ taskId: last.id }] })
  const calendar = createTaskPage({ ...input, mode: 'calendar' })
  expect(calendar.visibleTasks).toEqual([done, ...open.slice(0, 99)])
  expect(createTaskPage({ ...input, mode: 'calendar', requestedPage: 2 }).visibleTasks)
    .toEqual([open[99], open[100], last])
})

it('limits calendar groups and bulk selection to each project month plus undated tasks', () => {
  const second = { ...project, id: 'second' }
  const other = { ...task('other', '2026-11-01'), projectId: second.id }
  const outside = task('outside', '2026-11-01')
  const matches = [other, outside, ...tasks]
  const input = {
    mode: 'calendar' as const, group: 'none' as const, requestedPage: 1,
    matches, projects: [project, second], listsByProject: new Map(),
    calendarMonths: new Map([[project.id, '2026-10']]),
  }
  const page = createTaskPage(input)
  expect(page.visibleTasks).toEqual([other, ...tasks])
  const view = page.sections[0].projection
  if (view.mode !== 'calendar') {throw new Error('Missing Calendar projection')}
  expect(view.sections.map(day => day.key)).toEqual(['2026-10-20', 'undated'])
  expect(createTaskPage({ ...input, mode: 'timeline' }).visibleTasks).toEqual(matches)
})

it('pages schedules chronologically while preserving ties, the full timeline span and month scope', () => {
  const late = task('late', '2027-01-01')
  const undated = task('undated')
  const early = Array.from({ length: 101 }, (_, i) => task(String(i), '2026-10-20'))
  const input = {
    matches: [undated, late, ...early], projects: [project], listsByProject: new Map(),
    group: 'none' as const, requestedPage: 2,
  }
  const timeline = createTaskPage({ ...input, mode: 'timeline' })
  expect(timeline.visibleTasks).toEqual([early[100], late, undated])
  expect(timeline.sections[0].projection).toMatchObject({ start: '2026-10-20', end: '2027-01-01' })
  const calendar = createTaskPage({
    ...input, mode: 'calendar', calendarMonths: new Map([[project.id, '2026-10']]),
  })
  expect(calendar.pageTotal).toBe(102)
  expect(calendar.visibleTasks).toEqual([early[100], undated])
  expect(calendar.sections[0].projection).toMatchObject({
    sections: [{ key: '2026-10-20', total: 101, tasks: [early[100]] }, { key: 'undated', tasks: [undated] }],
  })
})
