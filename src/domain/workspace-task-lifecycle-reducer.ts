import { moveItemWithinGroup, moveItemBeforePeer, moveItemAfterPeer } from './manual-order'
import { addTaskAttachment, addTaskTrackedMinutes, archiveTask, deleteTaskAttachment, deleteTaskTimeEntry, moveTaskToProject, renameTask, restoreTask, setTaskDescription, setTaskList, setTaskDueDate, setTaskRecurrence, setTaskTimeEstimate, startTaskTimer, stopTaskTimer, setTaskStartDate, setTaskMilestone, captureTaskGanttBaseline } from './task'

import type { Task } from './task'

import type { WorkspaceState, WorkspaceBaseAction } from './workspace-model'
import { collectTaskSubtreeIds } from './task-hierarchy'
import { updateTasks } from './workspace-reducer-helpers'

type reduceTaskLifecycleAction = Extract<
  WorkspaceBaseAction,
  { type:
    | 'task/added'
    | 'task/archived'
    | 'task/archivedBulk'
    | 'task/restored'
    | 'task/restoredBulk'
    | 'task/statusChanged'
    | 'task/recurringCompleted'
    | 'task/recurrenceChanged'
    | 'task/timeEstimateChanged'
    | 'task/timeTrackedManually'
    | 'task/timerStarted'
    | 'task/timerStopped'
    | 'task/timeEntryDeleted'
    | 'task/attachmentAdded'
    | 'task/attachmentDeleted'
    | 'task/statusChangedBulk'
    | 'task/titleChanged'
    | 'task/priorityChanged'
    | 'task/priorityChangedBulk'
    | 'task/ganttBaselineCaptured'
    | 'task/milestoneChanged'
    | 'task/startDateChanged'
    | 'task/startDateChangedBulk'
    | 'task/dueDateChanged'
    | 'task/dueDateChangedBulk'
    | 'task/descriptionChanged'
    | 'task/projectChanged'
    | 'task/projectChangedBulk'
    | 'task/listChanged'
    | 'task/listChangedBulk'
    | 'task/moved'
    | 'task/reordered'
  }
>

export function sameScope(candidate: Task, target: Task) {
  return candidate.projectId === target.projectId &&
    candidate.listId === target.listId &&
    candidate.parentTaskId === target.parentTaskId
}

export function reduceTaskLifecycle(
  state: WorkspaceState,
  action: reduceTaskLifecycleAction,
): WorkspaceState {
  switch (action.type) {
    case 'task/added': {
      const projectExists = state.projects.some(
        (project) => project.id === action.task.projectId,
      )

      if (!projectExists) {
        throw new Error('Cannot add a task to a missing project')
      }

      if (action.task.parentTaskId !== undefined) {
        if (action.task.parentTaskId === action.task.id) {
          throw new Error('Cannot add a task as its own subtask')
        }

        const parent = state.tasks.find(
          (candidate) => candidate.id === action.task.parentTaskId,
        )

        if (!parent) {
          throw new Error('Cannot add a subtask to a missing parent task')
        }

        if (parent.projectId !== action.task.projectId) {
          throw new Error(
            'Cannot add a subtask to a parent from another project',
          )
        }
      }

      if (action.task.listId !== undefined) {
        const list = (state.lists ?? []).find(
          (candidate) => candidate.id === action.task.listId,
        )

        if (!list) {
          throw new Error('Cannot add a task to a missing list')
        }

        if (list.projectId !== action.task.projectId) {
          throw new Error('Cannot add a task to a list from another project')
        }
      }

      return {
        ...state,
        tasks: [...state.tasks, action.task],
      }
    }

    case 'task/archived':
    case 'task/archivedBulk': {
      const roots = action.type === 'task/archived' ? [action.taskId] : action.taskIds
      return updateTasks(state, collectTaskSubtreeIds(state.tasks, roots), task => archiveTask(task, action.archivedAt))
    }

    case 'task/restored':
    case 'task/restoredBulk': {
      const roots = action.type === 'task/restored' ? [action.taskId] : action.taskIds
      return updateTasks(state, collectTaskSubtreeIds(state.tasks, roots), restoreTask)
    }

    case 'task/statusChanged':
    case 'task/statusChangedBulk':
      return updateTasks(state, action.type === 'task/statusChanged' ? action.taskId : new Set(action.taskIds),
        task => ({ ...task, status: action.status }))

    case 'task/recurringCompleted':
      return {
        ...state,
        tasks: [
          ...state.tasks.map((task) =>
            task.id === action.taskId ? { ...task, status: 'done' as const } : task,
          ),
          action.occurrence,
        ],
      }

    case 'task/recurrenceChanged':
      return updateTasks(state, action.taskId, task => setTaskRecurrence(task, action.recurrence))

    case 'task/timeEstimateChanged':
      return updateTasks(state, action.taskId, task => setTaskTimeEstimate(task, action.estimateMinutes))

    case 'task/timeTrackedManually':
      return updateTasks(state, action.taskId, task => addTaskTrackedMinutes(task, {
        id: action.entryId,
        minutes: action.minutes,
        now: action.now,
      }))

    case 'task/timerStarted':
      return updateTasks(state, action.taskId, task => startTaskTimer(task, action.startedAt))

    case 'task/timerStopped':
      return updateTasks(state, action.taskId, task => stopTaskTimer(task, {
        id: action.entryId,
        stoppedAt: action.stoppedAt,
      }))

    case 'task/timeEntryDeleted':
      return updateTasks(state, action.taskId, task => deleteTaskTimeEntry(task, action.entryId))

    case 'task/attachmentAdded':
      return updateTasks(state, action.taskId, task => addTaskAttachment(task, {
        id: action.attachmentId,
        name: action.name,
        sizeBytes: action.sizeBytes,
        mediaType: action.mediaType,
        fileId: action.fileId,
        now: action.now,
      }))

    case 'task/attachmentDeleted':
      return updateTasks(state, action.taskId, task => deleteTaskAttachment(task, action.attachmentId))

    case 'task/titleChanged':
      return updateTasks(state, action.taskId, task => renameTask(task, action.title))

    case 'task/priorityChanged':
    case 'task/priorityChangedBulk':
      return updateTasks(state, action.type === 'task/priorityChanged' ? action.taskId : new Set(action.taskIds),
        task => ({ ...task, priority: action.priority }))

    case 'task/ganttBaselineCaptured':
      return updateTasks(state, action.taskId, task => captureTaskGanttBaseline(task, action.capturedAt))

    case 'task/milestoneChanged':
      return updateTasks(state, action.taskId, task => setTaskMilestone(task, action.isMilestone))

    case 'task/startDateChanged':
    case 'task/startDateChangedBulk':
      return updateTasks(state, action.type === 'task/startDateChanged' ? action.taskId : new Set(action.taskIds),
        task => setTaskStartDate(task, action.startDate))

    case 'task/dueDateChanged':
    case 'task/dueDateChangedBulk':
      return updateTasks(state, action.type === 'task/dueDateChanged' ? action.taskId : new Set(action.taskIds),
        task => setTaskDueDate(task, action.dueDate))

    case 'task/descriptionChanged':
      return updateTasks(state, action.taskId, task => setTaskDescription(task, action.description))

    case 'task/projectChanged':
    case 'task/projectChangedBulk': {
      const single = action.type === 'task/projectChanged'
      if (!state.projects.some(project => project.id === action.projectId)) {
        throw new Error(single ? 'Cannot move a task to a missing project' : 'Cannot move tasks to a missing project')
      }

      const requested = new Set(single ? [action.taskId] : action.taskIds)
      const roots = state.tasks.filter(task => requested.has(task.id)).map(task => task.id)
      if (single && roots.length === 0) {return state}
      const movedIds = collectTaskSubtreeIds(state.tasks, roots)
      for (const task of state.tasks) {
        if (movedIds.has(task.id) && task.parentTaskId !== undefined &&
          !movedIds.has(task.parentTaskId) && task.projectId !== action.projectId) {
          throw new Error('Cannot move a subtask away from its parent project')
        }
      }

      return updateTasks(state, movedIds, task => {
        const moved = moveTaskToProject(task, action.projectId)
        return task.projectId === action.projectId ? moved : setTaskList(moved, null)
      })
    }

    case 'task/listChanged':
    case 'task/listChangedBulk': {
      const single = action.type === 'task/listChanged'
      const requested = new Set(single ? [action.taskId] : action.taskIds)
      const targets = state.tasks.filter(task => requested.has(task.id))
      if (single && targets.length === 0) {return state}

      const list = action.listId === null ? undefined : (state.lists ?? []).find(candidate => candidate.id === action.listId)
      if (action.listId !== null && !list) {
        throw new Error(single ? 'Cannot assign a task to a missing list' : 'Cannot assign tasks to a missing list')
      }
      if (list && targets.some(task => task.projectId !== list.projectId)) {
        throw new Error(single ? 'Cannot assign a task to a list from another project' : 'Cannot assign tasks to a list from another project')
      }
      return updateTasks(state, requested, task => setTaskList(task, action.listId))
    }

    case 'task/moved':
      return {
        ...state,
        tasks: moveItemWithinGroup(
          state.tasks,
          action.taskId,
          action.direction,
          sameScope,
        ),
      }

    case 'task/reordered': {
      const source = state.tasks.find((task) => task.id === action.taskId)
      const destination = state.tasks.find((task) => task.id === action.targetTaskId)
      if (!source || !destination) {throw new Error('Cannot reorder a missing Task')}
      if (source.id === destination.id) {throw new Error('Cannot reorder a Task onto itself')}
      if (!sameScope(source, destination)) {
        throw new Error('Cannot reorder Tasks outside the same sibling group')
      }
      const reorder = action.placement === 'before' ? moveItemBeforePeer : moveItemAfterPeer
      return {
        ...state,
        tasks: reorder(state.tasks, action.taskId, action.targetTaskId, sameScope),
      }
    }
  }
}
