import type { ReactNode } from 'react'
import { useState } from 'react'
import type { Task } from './domain/task'
import { errorMessage } from './workspace-ui-error'

interface TaskTextCommands {
  rename?: (taskId: string, title: string) => void | boolean
  describe?: (taskId: string, description: string | null) => void | boolean
}

type DraftField = 'title' | 'description'
type Drafts = Record<string, Partial<Record<DraftField, string>>>

/** Drafts belong to Task editing, and survive changes in the active view. */
export function useTaskTextEditing(commands: TaskTextCommands, reportError: (message: string | null) => void) {
  const [drafts, setDrafts] = useState<Drafts>({})

  function value(task: Task, field: DraftField): string {
    return drafts[task.id]?.[field] ?? task[field] ?? ''
  }

  function change(taskId: string, field: DraftField, next: string) {
    setDrafts(current => ({
      ...current,
      [taskId]: { ...current[taskId], [field]: next },
    }))
  }

  function discard(task: Task, field: DraftField) {
    setDrafts(current => {
      const draft = { ...current[task.id] }
      delete draft[field]
      const next = { ...current }
      if (Object.keys(draft).length === 0) {delete next[task.id]}
      else {next[task.id] = draft}
      return next
    })
  }

  function save(task: Task, field: DraftField) {
    try {
      const text = value(task, field)
      const accepted = field === 'title'
        ? commands.rename?.(task.id, text)
        : commands.describe?.(task.id, text || null)
      if (accepted === false) {return false}
      discard(task, field)
      reportError(null)
      return true
    } catch (error) {
      reportError(errorMessage(error))
      return false
    }
  }

  return { canRename: !!commands.rename, canDescribe: !!commands.describe, value, change, save, discard }
}

type TextEditing = ReturnType<typeof useTaskTextEditing>

export function TaskTextEditor({ task, editing, children }: { task: Task; editing: TextEditing; children?: ReactNode }) {
  return (
    <>
      {editing.canRename ? (
        <form className="text-property task-title-edit" onSubmit={event => {event.preventDefault(); editing.save(task, 'title')}}>
          <label className="sr" htmlFor={`task-edit-${task.id}`}>Title</label>
          <textarea rows={1}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                event.preventDefault()
                editing.save(task, 'title')
              }
            }}
            aria-label={`Title for ${task.title}`}
            id={`task-edit-${task.id}`}
            value={editing.value(task, 'title')}
            onChange={event => editing.change(task.id, 'title', event.target.value.replaceAll(/[\r\n]+/g, ' '))}
          />
          {editing.value(task, 'title') !== (task.title ?? '') && (
            <div className="draft-actions">
              <small>Unsaved</small>
              <button type="button" aria-label={`Discard title changes for ${task.title}`}
                onClick={event => {
                  event.currentTarget.form?.querySelector('textarea')?.focus()
                  editing.discard(task, 'title')
                }}>Discard</button>
              <button type="submit" aria-label={`Save title for ${task.title}`}>Save</button>
            </div>
          )}
        </form>
      ) : null}
      {children}
      {editing.canDescribe ? (
        <form className="text-property" onSubmit={event => {event.preventDefault(); editing.save(task, 'description')}}>
          <label htmlFor={`task-description-${task.id}`}>Description</label>
          <textarea aria-keyshortcuts="Control+Enter Meta+Enter" onKeyDown={event => {
            if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) {
              event.preventDefault()
              editing.save(task, 'description')
            }
          }} placeholder="Add a description…"
            aria-label={`Description for ${task.title}`}
            id={`task-description-${task.id}`}
            value={editing.value(task, 'description')}
            onChange={event => editing.change(task.id, 'description', event.target.value)}
          />
          {editing.value(task, 'description') !== (task.description ?? '') && (
            <div className="draft-actions">
              <small>Unsaved</small>
              <button type="button" aria-label={`Discard description changes for ${task.title}`}
                onClick={event => {
                  event.currentTarget.form?.querySelector('textarea')?.focus()
                  editing.discard(task, 'description')
                }}>Discard</button>
              <button type="submit" aria-label={`Save description for ${task.title}`}>Save</button>
            </div>
          )}
        </form>
      ) : null}
    </>
  )
}
