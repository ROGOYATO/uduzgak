import { useState } from 'react'
import { WorkspaceIcon } from './WorkspaceIcon'
import { TaskMetadata } from './TaskMetadata'
import type { TaskDirectory } from './TaskMetadata'
import type { useTaskTextEditing } from './TaskTextEditing'
import type { TaskCustomFieldCommands } from './TaskCustomFieldEditing'
import type { CustomFieldDefinition } from './domain/custom-field'
import { BoardStatusActions, boardStatusLabel } from './BoardStatusInteraction'
import type { useBoardStatusInteraction } from './BoardStatusInteraction'
import { RelativeReorder } from './RelativeReorder'
import { TaskActionDisclosure } from './TaskActionDisclosure'
import type { TaskActionCommands } from './TaskActionDisclosure'
import { selectValue, taskStatuses, taskPriorities } from './select-value'
import type { MoveDirection } from './domain/manual-order'
import type { Task, TaskPriority } from './domain/task'
import type { TaskViewMode } from './domain/view-preferences'

export interface TaskWorkItemCommands extends TaskActionCommands {
  onMoveTask?: (taskId: string, direction: MoveDirection) => void | boolean
  onMoveTaskBefore?: (taskId: string, targetTaskId: string) => void | boolean
  onMoveTaskAfter?: (taskId: string, targetTaskId: string) => void | boolean
  onChangeTaskPriority?: (taskId: string, priority: TaskPriority) => void | boolean
  onChangeTaskStartDate?: (taskId: string, startDate: string | null) => void | boolean
  onChangeTaskDueDate?: (taskId: string, dueDate: string | null) => void | boolean
}

interface TaskWorkItemProps extends TaskWorkItemCommands, TaskCustomFieldCommands {
  boardField?: CustomFieldDefinition
  directory: TaskDirectory
  textEditing: ReturnType<typeof useTaskTextEditing>
  task: Task
  parentTask?: Task
  immediateSubtaskCount: number
  viewMode: TaskViewMode
  manualSort: boolean
  detailsOpen: boolean
  selected: boolean
  canChangeStatus: boolean
  projectTasks: ReadonlyArray<Task>
  activeTasksById: ReadonlyMap<string, Task>
  board: ReturnType<typeof useBoardStatusInteraction>
  onOpenDetails: () => void
  onSelect: (selected: boolean) => void
  onReordered: (message: string) => void
  onTaskRemoved: (taskId: string) => void
  reportError: (message: string | null) => void
}

export function TaskOpenButton({ taskId, title, detailsOpen, onOpenDetails }: {
  taskId: string
  title: string
  detailsOpen: boolean
  onOpenDetails: () => void
}) {
  return (
    <button type="button" id={`task-open-${taskId}`} data-task-id={taskId}
      className="task-detail-trigger"
      aria-label={`Open details for ${title}`}
      aria-expanded={detailsOpen}
      aria-controls={detailsOpen ? 'task-detail-panel' : undefined}
      onClick={onOpenDetails}>
      {title}
    </button>
  )
}

export function TaskWorkItem(props: TaskWorkItemProps) {
  const { task, viewMode, detailsOpen, selected, onOpenDetails, onSelect, textEditing, boardField } = props
  const [original, setOriginal] = useState<string | null>(null)
  const current = boardField && task.customFieldValues?.[boardField.id]
  function finish() {
    setOriginal(null)
    requestAnimationFrame(() => document.getElementById(`task-open-${task.id}`)?.focus())
  }
  return (
    <li
      data-status={task.status}
      data-priority={task.priority}
      draggable={original === null && viewMode === 'board'}
      onDragStart={viewMode === 'board' ? event => props.board.startDrag(event, task) : undefined}
      onDragEnd={viewMode === 'board' ? props.board.endDrag : undefined}
      className={viewMode === 'board' ? 'task-work-item task-board-card' : 'task-work-item'}
      aria-label={viewMode === 'board' ? `${boardStatusLabel(task.status)} board task ${task.title}` : undefined}
    >
      {original === null ? <>
        <TaskOpenButton taskId={task.id} title={task.title} detailsOpen={detailsOpen} onOpenDetails={onOpenDetails} />
        {textEditing.canRename && viewMode === 'list' ? (
          <button className="rename-inline" type="button" aria-label={`Quick rename ${task.title}`}
            onClick={() => setOriginal(textEditing.value(task, 'title'))}><WorkspaceIcon name="pencil" /></button>
        ) : null}
      </> : (
        <form className="inline-edit" onSubmit={event => {
          event.preventDefault()
          if (textEditing.save(task, 'title')) {finish()}
        }}>
          <input autoFocus aria-label={`Quick title for ${task.title}`} value={textEditing.value(task, 'title')}
            onChange={event => textEditing.change(task.id, 'title', event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Escape') {textEditing.change(task.id, 'title', original); finish()}
            }} />
          <button type="submit" aria-label="Save quick title"><WorkspaceIcon name="check" /></button>
          <button type="button" aria-label="Cancel quick rename" onClick={() => {
            textEditing.change(task.id, 'title', original)
            finish()
          }}><WorkspaceIcon name="close" /></button>
        </form>
      )}
      <TaskMetadata directory={props.directory} task={task} />
      {boardField && props.onChangeTaskCustomFieldValue ? (
        <select className="stage-select" aria-label={`Move ${task.title} to column`} value={typeof current === 'string' ? current : ''}
          onChange={event => {
            if (props.onChangeTaskCustomFieldValue?.(task.id, boardField.id, event.target.value || null) !== false) {
              requestAnimationFrame(() => document.getElementById(`task-open-${task.id}`)?.focus())
            }
          }}>
          <option value="">Unassigned</option>
          {boardField.options?.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
        </select>
      ) : null}
      <label className="task-selection">
        <input
          type="checkbox"
          aria-label={`Select task ${task.title}`}
          checked={selected}
          onChange={(event) =>
            onSelect(event.target.checked)
          }
        />
        <span className="task-selection-text">Select</span>
      </label>
      <TaskWorkItemControls {...props} />
    </li>
  )
}

export function TaskWorkItemControls({
  task, parentTask, immediateSubtaskCount, viewMode, manualSort,
  canChangeStatus, projectTasks, activeTasksById, board, onReordered,
  onTaskRemoved, reportError, onMoveTask, onMoveTaskBefore, onMoveTaskAfter,
  onChangeTaskPriority, onChangeTaskStartDate, onChangeTaskDueDate,
  onDuplicateTask, onSaveTaskTemplate, onArchiveTask, onDeleteTask,
}: Omit<TaskWorkItemProps, 'detailsOpen' | 'selected' | 'onOpenDetails' | 'onSelect'>) {
  const dates = (
    <>
      {onChangeTaskStartDate ? (
        <div className="task-quick-field">
          <label htmlFor={`task-start-date-${task.id}`}>
            Start date
          </label>
          <input
            id={`task-start-date-${task.id}`}
            aria-label={`Start date for ${task.title}`}
            title="Start date"
            type="date"
            value={task.startDate ?? ''}
            onChange={(event) =>
              onChangeTaskStartDate(
                task.id,
                event.target.value || null,
              )
            }
          />
        </div>
      ) : null}

      {onChangeTaskDueDate ? (
        <div className="task-quick-field">
          <label htmlFor={`task-due-date-${task.id}`}>
            Due date
          </label>
          <input
            id={`task-due-date-${task.id}`}
            aria-label={`Due date for ${task.title}`}
            title="Due date"
            type="date"
            value={task.dueDate ?? ''}
            onChange={(event) =>
              onChangeTaskDueDate(
                task.id,
                event.target.value || null,
              )
            }
          />
        </div>
      ) : null}
    </>
  )
  return (
    <>
      <span hidden={immediateSubtaskCount === 0}
        aria-label={`Subtask count for ${task.title}`}
      >
        {immediateSubtaskCount}{' '}
        {immediateSubtaskCount === 1
          ? 'subtask'
          : 'subtasks'}
      </span>
      {manualSort && onMoveTaskBefore && viewMode === 'list' ? (
        <>
          <button type="button" draggable aria-label={`Drag task ${task.title}`}
            onDragStart={(event) => {
              event.dataTransfer.setData('text/plain', task.id)
              event.dataTransfer.effectAllowed = 'move'
            }}>Drag {task.title}</button>
          {onMoveTaskAfter ? (
            <button type="button" aria-label={`Drop after task ${task.title}`}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault()
                const draggedTaskId = event.dataTransfer.getData('text/plain')
                if (draggedTaskId && draggedTaskId !== task.id) {
                  if (onMoveTaskAfter(draggedTaskId, task.id) === false) {return}
                  const draggedTask = activeTasksById.get(draggedTaskId)
                  if (draggedTask) {onReordered(`Moved ${draggedTask.title} after ${task.title}`)}
                }
              }}>Drop after {task.title}</button>
          ) : null}
          <button type="button" aria-label={`Drop before task ${task.title}`}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault()
              const draggedTaskId = event.dataTransfer.getData('text/plain')
              if (draggedTaskId && draggedTaskId !== task.id) {onMoveTaskBefore(draggedTaskId, task.id)}
            }}>Drop before {task.title}</button>
        </>
      ) : null}
      {manualSort && viewMode === 'list' && (onMoveTaskBefore || onMoveTaskAfter) ? (
        <RelativeReorder label={`task ${task.title}`}
          getCandidates={() => projectTasks.filter(candidate => candidate.id !== task.id &&
            candidate.listId === task.listId && candidate.parentTaskId === task.parentTaskId)
            .map(candidate => ({ id: candidate.id, label: candidate.title }))}
          onMoveBefore={onMoveTaskBefore ? candidate => {
            if (onMoveTaskBefore(task.id, candidate.id) === false) {return false}
            onReordered(`Moved ${task.title} before ${candidate.label}`)
          } : undefined}
          onMoveAfter={onMoveTaskAfter ? candidate => {
            if (onMoveTaskAfter(task.id, candidate.id) === false) {return false}
            onReordered(`Moved ${task.title} after ${candidate.label}`)
          } : undefined} />
      ) : null}
      {manualSort && onMoveTask ? (
        <>
          <button
            type="button"
            onClick={() => onMoveTask(task.id, 'up')}
          >
            Move task {task.title} up
          </button>
          <button
            type="button"
            onClick={() => onMoveTask(task.id, 'down')}
          >
            Move task {task.title} down
          </button>
        </>
      ) : null}
      {parentTask ? (
        <span>Subtask of {parentTask.title}</span>
      ) : null}

      <div className="task-quick-fields">
        {canChangeStatus ? (
          <div className="task-quick-field">
            <label htmlFor={`task-status-${task.id}`}>
              Status
            </label>
            <select
              id={`task-status-${task.id}`}
              aria-label={`Status for ${task.title}`}
              value={task.status}
              onChange={event => selectValue(event.target.value, taskStatuses, status => board.select(task.id, status, viewMode === 'board'))}
            >
              <option value="todo">To do</option>
              <option value="doing">Doing</option>
              <option value="done">Done</option>
            </select>
          </div>
        ) : null}

        {onChangeTaskPriority ? (
          <div className="task-quick-field">
            <label htmlFor={`task-priority-${task.id}`}>
              Priority
            </label>
            <WorkspaceIcon name="flag" />
            <select
              id={`task-priority-${task.id}`}
              aria-label={`Priority for ${task.title}`}
              value={task.priority}
              onChange={(event) =>
                selectValue(event.target.value, taskPriorities, priority => onChangeTaskPriority(task.id, priority))
              }
            >
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
            </select>
          </div>
        ) : null}

        {viewMode === 'board' && (onChangeTaskStartDate || onChangeTaskDueDate) ? (
          <details className="board-dates">
            <summary aria-label={`Dates for ${task.title}`}>
              <WorkspaceIcon name="calendar" />{task.dueDate ? `Due ${task.dueDate}` : task.startDate ? `Starts ${task.startDate}` : 'Set dates'}
            </summary>
            {dates}
          </details>
        ) : dates}
      </div>

      {viewMode === 'board' && canChangeStatus ? (
        <BoardStatusActions task={task} interaction={board} />
      ) : null}
      <TaskActionDisclosure task={task} onDuplicateTask={onDuplicateTask}
        onSaveTaskTemplate={onSaveTaskTemplate} onArchiveTask={onArchiveTask}
        onDeleteTask={onDeleteTask} reportError={reportError}
        onTaskRemoved={onTaskRemoved} />
    </>
  )
}
