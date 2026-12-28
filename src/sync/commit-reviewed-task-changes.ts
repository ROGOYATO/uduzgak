import type { WorkspaceStore } from '../application/workspace-store'
import type { ActivityTrackableWorkspaceAction } from '../domain/workspace'
import { workspaceReducer } from '../domain/workspace'
import { createNextRecurringTaskOccurrence } from '../domain/task'
import { planReviewedTaskChanges } from './apply-reviewed-task-changes'
import type { PreviewedTaskChange } from './task-change-preview'

/** Simulate all approved edits before a single persisted Workspace commit. */
export function commitReviewedTaskChanges(
  store: WorkspaceStore,
  changes: ReadonlyArray<PreviewedTaskChange>,
  occurredAt: string,
  options: { nextId?: () => string } = {},
): number {
  if (changes.length === 0) {return 0}
  const instant = new Date(occurredAt)
  if (Number.isNaN(instant.getTime()) || instant.toISOString() !== occurredAt) {
    throw new Error('Task activity timestamp must be a canonical ISO instant')
  }
  let candidate = store.getState()
  const actions = planReviewedTaskChanges(candidate.tasks, changes)
  for (const action of actions) {
    const task = candidate.tasks.find(item => item.id === action.taskId)
    if (!task || task.archivedAt !== undefined)
      {throw new Error('Unknown or archived reviewed Task')}
    let nextAction: ActivityTrackableWorkspaceAction = action
    if (action.type === 'task/statusChanged' && action.status === 'done') {
      if (task.recurrence !== undefined && task.status !== 'done') {
        if (!options.nextId) {throw new Error('Reviewed recurring Task requires an ID allocator')}
        const nextId = options.nextId()
        if (!nextId || candidate.tasks.some(item => item.id === nextId))
          {throw new Error('Reviewed recurring Task ID conflict')}
        const occurrence = createNextRecurringTaskOccurrence(
          { ...task, status: 'done' },
          { id: nextId, now: occurredAt },
        )
        nextAction = { type: 'task/recurringCompleted', taskId: task.id, occurrence }
      }
    }
    candidate = workspaceReducer(candidate, {
      type: 'workspace/taskActivityTracked',
      action: nextAction,
      occurredAt,
    })
  }
  store.dispatch({ type: 'workspace/editCommitted', workspace: candidate })
  return actions.length
}
