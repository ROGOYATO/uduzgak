import { expect, it } from 'vitest'
import type { Task } from './task'
import { timelineBounds } from './task-timeline'

const tasks: Array<Task> = [
  {
    id: 'task-late',
    projectId: 'project-1',
    title: 'Alpha later',
    status: 'todo',
    priority: 'normal',
    dueDate: '2026-09-12',
    createdAt: '2026-09-06T10:00:00.000Z',
  },
  {
    id: 'task-early-b',
    projectId: 'project-1',
    title: 'Beta early',
    status: 'doing',
    priority: 'high',
    dueDate: '2026-09-08',
    createdAt: '2026-09-06T10:01:00.000Z',
  },
  {
    id: 'task-undated',
    projectId: 'project-1',
    title: 'Delta unscheduled',
    status: 'todo',
    priority: 'low',
    createdAt: '2026-09-06T10:02:00.000Z',
  },
  {
    id: 'task-early-a',
    projectId: 'project-1',
    title: 'Gamma early',
    status: 'done',
    priority: 'normal',
    dueDate: '2026-09-08',
    createdAt: '2026-09-06T10:03:00.000Z',
  },
]

it('includes single dates in the same scale as complete schedules', () => {
  expect(timelineBounds(tasks)).toEqual({ start: '2026-09-08', end: '2026-09-12' })
  const first = { ...tasks[0], startDate: '2026-09-01', dueDate: undefined }
  const last = { ...tasks[0], startDate: '2026-09-13', dueDate: '2026-09-17' }
  expect(timelineBounds([first, ...tasks, last])).toEqual({ start: '2026-09-01', end: '2026-09-17' })
})
