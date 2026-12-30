export type Status = 'todo' | 'doing' | 'done'
export interface TaskFields {
  title: string
  status: Status
  priority?: 'high' | 'low'
  assignee?: string
  due?: string
  note?: string
}
export interface Task extends TaskFields { id: string }
export interface TaskEdit {
  add?: TaskFields
  id?: string
  /** A null removes the field. */
  changes?: { [Name in keyof TaskFields]?: TaskFields[Name] | null }
  remove?: boolean
  before?: string | null
}
export const maxTitle: number
export const maxNote: number
export function validDate(value: unknown): boolean
export function readTitle(text: string): Omit<TaskFields, 'status' | 'note'>
export function parseTasks(text: string): Array<Task>
export function serializeTasks(tasks: ReadonlyArray<Partial<TaskFields> & { title: string }>): string
export function editTasks(text: string, edit: TaskEdit): { text: string; index?: number } | undefined
