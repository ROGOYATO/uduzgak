import { expect, it } from 'vitest'
import { createProject } from './project'
import { createTask } from './task'
import { deriveWorkspaceTaskIndex, groupByProject } from './workspace-task-view-index'

it('indexes workspace tasks in source order, excluding archived branches from active counts', () => {
  const now = '2026-10-26T08:00:00.000Z'
  const project = createProject({ id: 'p', name: 'Active', now })
  const archivedProject = { ...createProject({ id: 'q', name: 'Archived', now }), archivedAt: now }
  const task = (id: string, projectId = 'p') => createTask({ id, projectId, title: id, now })
  const root = { ...task('root'), listId: 'l' }
  const child = { ...task('child'), parentTaskId: root.id, listId: 'l' }
  const archived = { ...task('archive'), archivedAt: now }
  const archivedChild = { ...task('archived-child'), parentTaskId: archived.id, archivedAt: now }
  const state = { projects: [project, archivedProject], tasks: [child, archivedChild, root, archived, task('hidden', 'q')],
    lists: [{ id: 'l', projectId: 'p', name: 'List', createdAt: now }] }
  const index = deriveWorkspaceTaskIndex(state)
  expect(index.activeTasks).toEqual([child, root])
  expect(index.archivedTaskRoots).toEqual([archived])
  expect(index.tasksByProject.get('p')).toEqual([child, root])
  expect(index.tasksByProject.has('q')).toBe(false)
  expect(index.tasksById.get('archived-child')).toBe(archivedChild)
  expect(index.activeTasksById.has('archived-child')).toBe(false)
  expect(index.listCounts.get('l')).toBe(2)
  expect(index.subtasksByParent.get('root')).toEqual([child])
  expect(index.listsByProject.get('p')).toEqual(state.lists)
  expect(groupByProject([root, child]).get('p')).toEqual([root, child])
})
