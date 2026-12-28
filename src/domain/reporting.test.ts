import { describe, expect, it } from 'vitest'
import { createGoal } from './goal'
import { createProject } from './project'
import { createTask } from './task'
import type { Task } from './task'
import { deriveWorkspaceReportingSnapshot, reportTasks } from './reporting'

const now = '2026-10-03T09:00:00.000Z'
const alpha = createProject({ id: 'alpha', name: 'Alpha', now })
const beta = createProject({ id: 'beta', name: 'Beta', now })
const archived = { ...createProject({ id: 'archived', name: 'Archived', now }), archivedAt: now }

function task(id: string, patch: Partial<Task> = {}) {
  return { ...createTask({ id, projectId: alpha.id, title: id, now }), ...patch }
}

describe('Workspace reporting', () => {
  it('reports active work, due dates, priority, empty projects and goals without mutating the workspace', () => {
    const workspace = {
      projects: [alpha, beta, archived],
      tasks: [
        task('overdue', { priority: 'low', dueDate: '2026-10-02' }),
        task('today', { status: 'doing', priority: 'high', dueDate: '2026-10-03' }),
        task('upcoming', { priority: 'high', dueDate: '2026-10-04' }),
        task('unscheduled'),
        task('completed-overdue', { status: 'done', priority: 'low', dueDate: '2026-10-01' }),
        task('completed', { status: 'done' }),
        task('archived-task', { status: 'done', archivedAt: now }),
        task('archived-project-task', { projectId: archived.id, status: 'done' }),
      ],
      goals: [createGoal({
        id: 'goal-1', name: 'Adoption', targetType: 'manual', targetValue: 100, currentValue: 25,
      })],
    }
    const before = structuredClone(workspace)
    expect(deriveWorkspaceReportingSnapshot(workspace, '2026-10-03')).toEqual({
      taskStatus: { todo: 3, doing: 1, done: 2, total: 6, completionPercent: (2 / 6) * 100 },
      taskPriority: { low: 2, normal: 2, high: 2, total: 6 },
      openTaskDueDates: { overdue: 1, dueToday: 1, upcoming: 1, unscheduled: 1, totalOpen: 4 },
      projects: [
        { projectId: alpha.id, projectName: alpha.name, totalTasks: 6, doneTasks: 2, completionPercent: (2 / 6) * 100 },
        { projectId: beta.id, projectName: beta.name, totalTasks: 0, doneTasks: 0, completionPercent: 0 },
      ],
      goals: [{ goalId: 'goal-1', goalName: 'Adoption', targetType: 'manual', currentValue: 25, targetValue: 100, percent: 25 }],
    })
    const ids = (scope: Parameters<typeof reportTasks>[2]) =>
      reportTasks(workspace, '2026-10-03', scope).map(task => task.id)
    expect(ids('active')).toHaveLength(6)
    expect(ids('attention')).toEqual(['overdue', 'today'])
    expect(ids('open')).toEqual(['overdue', 'today', 'upcoming', 'unscheduled'])
    expect(ids('high')).toEqual(['today', 'upcoming'])
    expect(ids('done')).toEqual(['completed-overdue', 'completed'])
    expect(ids({ projectId: archived.id })).toEqual([])
    expect(workspace).toEqual(before)
  })

  it('returns zero counts, not NaN, for an empty workspace', () => {
    expect(deriveWorkspaceReportingSnapshot({ projects: [], tasks: [] }, '2026-10-03')).toEqual({
      taskStatus: { todo: 0, doing: 0, done: 0, total: 0, completionPercent: 0 },
      taskPriority: { low: 0, normal: 0, high: 0, total: 0 },
      openTaskDueDates: { overdue: 0, dueToday: 0, upcoming: 0, unscheduled: 0, totalOpen: 0 },
      projects: [],
      goals: [],
    })
  })
})
