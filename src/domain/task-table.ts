import type { Task, TaskPriority, TaskStatus } from './task'
import type { TaskList } from './task-list'

export interface TaskTableRow {
  taskId: string
  title: string
  status: TaskStatus
  priority: TaskPriority
  dueDate?: string
  list: string
}

export function createTaskTableRows(
  tasks: Array<Task>,
  lists: Array<TaskList>,
): Array<TaskTableRow> {
  const listNames = new Map(lists.map((list) => [list.id, list.name]))

  return tasks.map((task) => ({
    taskId: task.id,
    title: task.title,
    status: task.status,
    priority: task.priority,
    dueDate: task.dueDate,
    list: task.listId ? (listNames.get(task.listId) ?? 'No list') : 'No list',
  }))
}
