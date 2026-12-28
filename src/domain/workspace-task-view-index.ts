import type { TaskRelationship } from './task-relationship'
import type { Task } from './task'
import type { WorkspaceState } from './workspace-model'

export function groupByProject<T extends { projectId: string }>(items: ReadonlyArray<T>): Map<string, Array<T>> {
  const groups = new Map<string, Array<T>>()
  for (const item of items) {
    const group = groups.get(item.projectId)
    if (group) {group.push(item)}
    else {groups.set(item.projectId, [item])}
  }
  return groups
}

export function deriveWorkspaceTaskIndex(state: WorkspaceState) {
  const activeProjects = state.projects.filter(project => project.archivedAt === undefined)
  const archivedProjects = state.projects.filter(project => project.archivedAt !== undefined)
  const activeProjectIds = new Set(activeProjects.map(project => project.id))
  const activeTasks: Array<Task> = []
  const archivedTasks: Array<Task> = []
  const tasksById = new Map<string, Task>()
  const activeTasksById = new Map<string, Task>()
  const listCounts = new Map<string, number>()
  const subtasksByParent = new Map<string, Array<Task>>()
  for (const task of state.tasks) {
    tasksById.set(task.id, task)
    if (!activeProjectIds.has(task.projectId)) {continue}
    if (task.archivedAt !== undefined) {
      archivedTasks.push(task)
      continue
    }
    activeTasks.push(task)
    activeTasksById.set(task.id, task)
    if (task.listId !== undefined) {listCounts.set(task.listId, (listCounts.get(task.listId) ?? 0) + 1)}
    if (task.parentTaskId !== undefined) {
      const children = subtasksByParent.get(task.parentTaskId)
      if (children) {children.push(task)}
      else {subtasksByParent.set(task.parentTaskId, [task])}
    }
  }
  const relationshipsByTask = new Map<string, Array<TaskRelationship>>()
  for (const relationship of state.relationships ?? []) {
    for (const id of new Set([relationship.sourceTaskId, relationship.targetTaskId])) {
      const entries = relationshipsByTask.get(id)
      if (entries) {entries.push(relationship)} else {relationshipsByTask.set(id, [relationship])}
    }
  }

  const archivedTaskRoots = archivedTasks.filter(task => task.parentTaskId === undefined || tasksById.get(task.parentTaskId)?.archivedAt === undefined)
  return { activeProjects, archivedProjects, activeProjectIds, activeTasks, archivedTaskRoots, tasksById, activeTasksById,
    relationshipsByTask, listCounts, subtasksByParent, tasksByProject: groupByProject(activeTasks), listsByProject: groupByProject(state.lists ?? []) }
}
