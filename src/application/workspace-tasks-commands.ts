import { createTaskGanttScheduleChange } from '../domain/task-gantt'
import { createSubtask, createTask, duplicateTask as duplicateTaskDomain } from '../domain/task'
import type { WorkspaceCommands, WorkspaceRuntime } from './workspace-command-contract'
import type { WorkspaceStore } from './workspace-store'
import { createTaskStatusTransition } from './task-status-transition'
import type { TrackedWorkspaceEdit } from './tracked-workspace-edit'

type Commands = Pick<WorkspaceCommands,
  | 'addTask'
  | 'addSubtask'
  | 'duplicateTask'
  | 'archiveTask'
  | 'archiveTasks'
  | 'restoreTask'
  | 'restoreTasks'
  | 'archiveProject'
  | 'restoreProject'
  | 'renameProject'
  | 'changeProjectDescription'
  | 'renameTask'
  | 'changeTaskStatus'
  | 'changeTaskRecurrence'
  | 'changeTaskTimeEstimate'
  | 'addTaskTrackedMinutes'
  | 'startTaskTimer'
  | 'stopTaskTimer'
  | 'deleteTaskTimeEntry'
  | 'addTaskAttachment'
  | 'deleteTaskAttachment'
  | 'changeTasksStatus'
  | 'changeTaskPriority'
  | 'changeTasksPriority'
  | 'changeTaskStartDate'
  | 'changeTasksStartDate'
  | 'changeTaskDueDate'
  | 'changeTasksDueDate'
  | 'captureTaskGanttBaseline'
  | 'changeTaskMilestone'
  | 'changeTaskGanttSchedule'
  | 'changeTaskDescription'
  | 'changeTaskProject'
  | 'changeTasksProject'
  | 'moveTask'
  | 'moveTaskBefore'
  | 'moveTaskAfter'
  | 'deleteTask'
  | 'deleteTasks'
  | 'deleteProject'
>

export function createTasksCommands(
  store: WorkspaceStore,
  runtime: WorkspaceRuntime,
  edits: TrackedWorkspaceEdit,
): Commands {
  const dispatchTracked = edits.dispatch
  return {
    addTask(projectId, title, listId) {
      const id = runtime.nextId()
      const now = runtime.now()
      const task = createTask({
        id,
        projectId,
        title,
        now,
        listId,
      })

      dispatchTracked(
        {
          type: 'task/added',
          task,
        },
        now,
      )

      return task
    },

    addSubtask(parentTaskId, title) {
      const parent = store
        .getState()
        .tasks.find((task) => task.id === parentTaskId)

      if (!parent) {
        throw new Error('Cannot create a subtask for a missing task')
      }

      const id = runtime.nextId()
      const now = runtime.now()
      const task = createSubtask({
        id,
        parent,
        title,
        now,
      })

      dispatchTracked(
        {
          type: 'task/added',
          task,
        },
        now,
      )

      return task
    },

    duplicateTask(taskId) {
      const source = store
        .getState()
        .tasks.find((task) => task.id === taskId)

      if (!source) {
        throw new Error('Cannot duplicate a missing task')
      }

      const id = runtime.nextId()
      const now = runtime.now()
      const task = duplicateTaskDomain(source, {
        id,
        now,
      })

      dispatchTracked(
        {
          type: 'task/added',
          task,
        },
        now,
      )

      return task
    },


    archiveTask(taskId) {
      const exists = store
        .getState()
        .tasks.some((task) => task.id === taskId)

      if (!exists) {
        throw new Error('Cannot archive a missing task')
      }

      const archivedAt = runtime.now()
      dispatchTracked(
        {
          type: 'task/archived',
          taskId,
          archivedAt,
        },
        archivedAt,
      )
    },

    archiveTasks(taskIds) {
      const archivedAt = runtime.now()
      dispatchTracked(
        {
          type: 'task/archivedBulk',
          taskIds: [...taskIds],
          archivedAt,
        },
        archivedAt,
      )
    },

    restoreTask(taskId) {
      const exists = store
        .getState()
        .tasks.some((task) => task.id === taskId)

      if (!exists) {
        throw new Error('Cannot restore a missing task')
      }

      dispatchTracked(
        {
          type: 'task/restored',
          taskId,
        },
        runtime.now(),
      )
    },

    restoreTasks(taskIds) {
      dispatchTracked(
        {
          type: 'task/restoredBulk',
          taskIds: [...taskIds],
        },
        runtime.now(),
      )
    },

    archiveProject(projectId) {
      const exists = store
        .getState()
        .projects.some((project) => project.id === projectId)

      if (!exists) {
        throw new Error('Cannot archive a missing project')
      }

      store.dispatch({
        type: 'project/archived',
        projectId,
        archivedAt: runtime.now(),
      })
    },

    restoreProject(projectId) {
      const exists = store
        .getState()
        .projects.some((project) => project.id === projectId)

      if (!exists) {
        throw new Error('Cannot restore a missing project')
      }

      store.dispatch({
        type: 'project/restored',
        projectId,
      })
    },

    renameProject(projectId, name) {
      store.dispatch({
        type: 'project/nameChanged',
        projectId,
        name,
      })
    },

    changeProjectDescription(projectId, description) {
      store.dispatch({
        type: 'project/descriptionChanged',
        projectId,
        description,
      })
    },

    renameTask(taskId, title) {
      dispatchTracked(
        {
          type: 'task/titleChanged',
          taskId,
          title,
        },
        runtime.now(),
      )
    },

    changeTaskStatus: createTaskStatusTransition(store, runtime, edits),

    changeTaskRecurrence(taskId, recurrence) {
      store.dispatch({
        type: 'task/recurrenceChanged',
        taskId,
        recurrence,
      })
    },

    changeTaskTimeEstimate(taskId, estimateMinutes) {
      store.dispatch({
        type: 'task/timeEstimateChanged',
        taskId,
        estimateMinutes,
      })
    },

    addTaskTrackedMinutes(taskId, minutes) {
      store.dispatch({
        type: 'task/timeTrackedManually',
        taskId,
        entryId: runtime.nextId(),
        minutes,
        now: runtime.now(),
      })
    },

    startTaskTimer(taskId) {
      store.dispatch({
        type: 'task/timerStarted',
        taskId,
        startedAt: runtime.now(),
      })
    },

    stopTaskTimer(taskId) {
      store.dispatch({
        type: 'task/timerStopped',
        taskId,
        entryId: runtime.nextId(),
        stoppedAt: runtime.now(),
      })
    },

    deleteTaskTimeEntry(taskId, entryId) {
      store.dispatch({
        type: 'task/timeEntryDeleted',
        taskId,
        entryId,
      })
    },

    addTaskAttachment(taskId, input) {
      store.dispatch({
        type: 'task/attachmentAdded',
        taskId,
        attachmentId: runtime.nextId(),
        name: input.name,
        sizeBytes: input.sizeBytes,
        mediaType: input.mediaType,
        fileId: input.fileId,
        now: runtime.now(),
      })
    },

    deleteTaskAttachment(taskId, attachmentId) {
      store.dispatch({
        type: 'task/attachmentDeleted',
        taskId,
        attachmentId,
      })
    },

    changeTasksStatus(taskIds, status) {
      dispatchTracked(
        {
          type: 'task/statusChangedBulk',
          taskIds: [...taskIds],
          status,
        },
        runtime.now(),
      )
    },

    changeTaskPriority(taskId, priority) {
      dispatchTracked(
        {
          type: 'task/priorityChanged',
          taskId,
          priority,
        },
        runtime.now(),
      )
    },

    changeTasksPriority(taskIds, priority) {
      dispatchTracked(
        {
          type: 'task/priorityChangedBulk',
          taskIds: [...taskIds],
          priority,
        },
        runtime.now(),
      )
    },

    changeTaskStartDate(taskId, startDate) {
      dispatchTracked(
        {
          type: 'task/startDateChanged',
          taskId,
          startDate,
        },
        runtime.now(),
      )
    },

    changeTasksStartDate(taskIds, startDate) {
      dispatchTracked(
        {
          type: 'task/startDateChangedBulk',
          taskIds: [...taskIds],
          startDate,
        },
        runtime.now(),
      )
    },

    changeTaskDueDate(taskId, dueDate) {
      dispatchTracked(
        {
          type: 'task/dueDateChanged',
          taskId,
          dueDate,
        },
        runtime.now(),
      )
    },

    changeTasksDueDate(taskIds, dueDate) {
      dispatchTracked(
        {
          type: 'task/dueDateChangedBulk',
          taskIds: [...taskIds],
          dueDate,
        },
        runtime.now(),
      )
    },

    captureTaskGanttBaseline(taskId) {
      const task = store.getState().tasks.find((candidate) => candidate.id === taskId)
      if (!task) {
        throw new Error('Cannot capture baseline for a missing task')
      }
      if (task.startDate === undefined || task.dueDate === undefined) {
        throw new Error('Cannot capture baseline without both Task dates')
      }
      store.dispatch({
        type: 'task/ganttBaselineCaptured',
        taskId,
        capturedAt: runtime.now(),
      })
    },

    changeTaskMilestone(taskId, isMilestone) {
      if (!store.getState().tasks.some((task) => task.id === taskId)) {
        throw new Error('Cannot update milestone on a missing task')
      }
      store.dispatch({ type: 'task/milestoneChanged', taskId, isMilestone })
    },

    changeTaskGanttSchedule(taskId, startDate, dueDate) {
      const task = store.getState().tasks.find(
        (candidate) => candidate.id === taskId,
      )

      if (!task) {
        throw new Error('Cannot schedule a missing task')
      }

      const schedule = createTaskGanttScheduleChange(
        task,
        startDate,
        dueDate,
      )
      const occurredAt = runtime.now()
      const movesForwardPastCurrentDue =
        task.dueDate !== undefined && schedule.startDate > task.dueDate

      const startAction = {
        type: 'task/startDateChanged' as const,
        taskId,
        startDate: schedule.startDate,
      }
      const dueAction = {
        type: 'task/dueDateChanged' as const,
        taskId,
        dueDate: schedule.dueDate,
      }

      if (movesForwardPastCurrentDue) {
        dispatchTracked(dueAction, occurredAt)
        dispatchTracked(startAction, occurredAt)
      } else {
        dispatchTracked(startAction, occurredAt)
        dispatchTracked(dueAction, occurredAt)
      }
    },

    changeTaskDescription(taskId, description) {
      store.dispatch({
        type: 'task/descriptionChanged',
        taskId,
        description,
      })
    },

    changeTaskProject(taskId, projectId) {
      dispatchTracked(
        {
          type: 'task/projectChanged',
          taskId,
          projectId,
        },
        runtime.now(),
      )
    },

    changeTasksProject(taskIds, projectId) {
      dispatchTracked(
        {
          type: 'task/projectChangedBulk',
          taskIds: [...taskIds],
          projectId,
        },
        runtime.now(),
      )
    },

    moveTask(taskId, direction) {
      store.dispatch({
        type: 'task/moved',
        taskId,
        direction,
      })
    },

    moveTaskBefore(taskId, targetTaskId) {
      store.dispatch({ type: 'task/reordered', taskId, targetTaskId, placement: 'before' })
    },

    moveTaskAfter(taskId, targetTaskId) {
      store.dispatch({ type: 'task/reordered', taskId, targetTaskId, placement: 'after' })
    },

    deleteTask(taskId) {
      dispatchTracked(
        {
          type: 'task/deleted',
          taskId,
        },
        runtime.now(),
      )
    },

    deleteTasks(taskIds) {
      dispatchTracked(
        {
          type: 'task/deletedBulk',
          taskIds: [...taskIds],
        },
        runtime.now(),
      )
    },

    deleteProject(projectId) {
      dispatchTracked(
        {
          type: 'project/deleted',
          projectId,
        },
        runtime.now(),
      )
    },
  }
}
