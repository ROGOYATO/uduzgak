import { createNextRecurringTaskOccurrence } from '../domain/task'

import type { TaskStatus } from '../domain/task'

import type { WorkspaceRuntime } from './workspace-command-contract'
import type { WorkspaceStore } from './workspace-store'
import type { TrackedWorkspaceEdit } from './tracked-workspace-edit'

export interface TaskStatusTransition {
  status: TaskStatus
  undo?: {
    available(): boolean
    restore(): boolean
  }
}

// A status reversal is a new tracked edit, not a rollback of activity history.
// Only offer it if neither direction creates additional domain effects.
export function createTaskStatusTransition(
  store: WorkspaceStore,
  runtime: WorkspaceRuntime,
  edits: TrackedWorkspaceEdit,
) {
  return (taskId: string, status: TaskStatus): TaskStatusTransition | undefined => {
    const task = store.getState().tasks.find((candidate) => candidate.id === taskId)
    if (!task || task.status === status) {return undefined}

    const occurredAt = runtime.now()
    const recurringCompletion = task.recurrence !== undefined && status === 'done'
    const edit = edits.prepare(
      recurringCompletion
        ? {
            type: 'task/recurringCompleted',
            taskId,
            occurrence: createNextRecurringTaskOccurrence(
              { ...task, status: 'done' },
              { id: runtime.nextId(), now: occurredAt },
            ),
          }
        : { type: 'task/statusChanged', taskId, status },
      occurredAt,
    )
    edit.commit()

    const after = edit.workspace.tasks.find((candidate) => candidate.id === taskId)
    if (!after) {return undefined}
    const result: TaskStatusTransition = { status: after.status }
    if (
      recurringCompletion || after.status !== status ||
      (task.status === 'done' && task.recurrence !== undefined)
    ) {return result}

    const inverse = { type: 'task/statusChanged' as const, taskId, status: task.status }
    const available = () => store.getState() === edit.workspace
    result.undo = {
      available,
      restore() {
        if (!available()) {return false}
        const reversal = edits.prepare(inverse, runtime.now())
        reversal.commit()
        return true
      },
    }
    return result
  }
}
