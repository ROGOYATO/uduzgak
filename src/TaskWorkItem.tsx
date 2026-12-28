import { sameScope } from './domain/workspace-task-lifecycle-reducer'
import { useRef, useState } from 'react'
import { WorkspaceIcon } from './WorkspaceIcon'
import { TaskMetadata } from './TaskMetadata'
import type { TaskDirectory } from './TaskMetadata'
import type { useTaskTextEditing } from './TaskTextEditing'
import type { TaskCustomFieldCommands } from './TaskCustomFieldEditing'
import type { CustomFieldDefinition } from './domain/custom-field'
import { boardStatusLabel } from './BoardStatusInteraction'
import type { useBoardStatusInteraction } from './BoardStatusInteraction'
import { RelativeReorder } from './RelativeReorder'
import { TaskActionDisclosure } from './TaskActionDisclosure'
import type { TaskMenuHandle } from './useTaskMenu'
import type { QuickActions, TaskActionCommands } from './TaskActionDisclosure'
import { selectValue, taskStatuses, taskPriorities } from './select-value'
import type { MoveDirection } from './domain/manual-order'
import type { Task, TaskPriority } from './domain/task'
import type { TaskViewMode } from './domain/view-preferences'

const cardDate = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' })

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
  draggedRow: Task | null
  setDraggedRow: (task: Task | null) => void
  detailsOpen: boolean
  selected: boolean
  canChangeStatus: boolean
  projectTasks: ReadonlyArray<Task>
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
  const menuRef = useRef<TaskMenuHandle>(null)
  const [original, setOriginal] = useState<string | null>(null)
  const manual = props.manualSort && viewMode === 'list' && !!props.onMoveTaskBefore
  const source = props.draggedRow
  const accepts = manual && source && source.id !== task.id && sameScope(source, task)
  const current = boardField && task.customFieldValues?.[boardField.id]
  function finish() {
    setOriginal(null)
    requestAnimationFrame(() => document.getElementById(`task-open-${task.id}`)?.focus())
  }
  return (
    <li
      onContextMenu={event => {
        const target = event.target
        // oxlint-disable-next-line @nkzw/no-instanceof -- Narrow the DOM target before checking editable controls.
        if (!(target instanceof Element) || target.closest('input, textarea, select, a') || window.getSelection()?.toString()) {return}
        event.preventDefault()
        menuRef.current?.openAt(event.clientX, event.clientY)
      }}
      data-moving={manual && source?.id === task.id}
      data-status={task.status}
      data-priority={task.priority}
      draggable={original === null && viewMode === 'board'}
      onDragStart={viewMode === 'board' ? event => props.board.startDrag(event, task) : undefined}
      onDragEnd={viewMode === 'board' ? props.board.endDrag : undefined}
      className={viewMode === 'board' ? 'task-work-item task-board-card' : 'task-work-item'}
      aria-label={viewMode === 'board' ? `${boardStatusLabel(task.status)} board task ${task.title}` : undefined}
    >
      {manual && <>
        <button type="button" draggable className="task-grip" aria-label={`Drag task ${task.title}`}
          title="Drag to reorder or click for destinations"
          onClick={event => event.currentTarget.closest('li')?.querySelector<HTMLButtonElement>('.relative-reorder > button')?.click()}
          onDragStart={event => {
            event.dataTransfer.setData('application/x-uduzgak-list-task', task.id)
            event.dataTransfer.effectAllowed = 'move'
            props.setDraggedRow(task)
          }}
          onDragEnd={() => props.setDraggedRow(null)}>
          <svg width="14" height="18" viewBox="0 0 14 18" fill="currentColor" aria-hidden="true">
            {[4, 10].map(x => [4, 9, 14].map(y => <circle key={x * 20 + y} cx={x} cy={y} r="1.5" />))}
          </svg>
        </button>
        {(['before', 'after'] as const).map(side => {
          const move = side === 'before' ? props.onMoveTaskBefore : props.onMoveTaskAfter
          return move && <span key={side} className={`row-drop ${side}`} hidden={!accepts}
            aria-label={`Drop ${side} task ${task.title}`}
            onDragOver={event => {
              if (!accepts) {return}
              event.preventDefault()
              event.currentTarget.classList.add('over')
            }}
            onDragLeave={event => event.currentTarget.classList.remove('over')}
            onDrop={event => {
              event.preventDefault()
              event.currentTarget.classList.remove('over')
              props.setDraggedRow(null)
              if (!accepts || event.dataTransfer.getData('application/x-uduzgak-list-task') !== source.id) {return}
              if (move(source.id, task.id) !== false) {props.onReordered(`Moved ${source.title} ${side} ${task.title}`)}
            }} />
        })}
      </>}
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
      {viewMode === 'board' && task.description && <p className="card-preview">{task.description}</p>}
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
      <input type="checkbox" className="task-selection" aria-label={`Select task ${task.title}`}
        checked={selected} onChange={event => onSelect(event.target.checked)} />
      <TaskWorkItemControls {...props} menuRef={menuRef} onInspect={onOpenDetails}
        onRename={textEditing.canRename ? () => setOriginal(textEditing.value(task, 'title')) : undefined} />
    </li>
  )
}

export function TaskWorkItemControls({
  task, parentTask, immediateSubtaskCount, viewMode, manualSort, menuRef, onInspect, onRename,
  canChangeStatus, projectTasks, board, onReordered,
  onTaskRemoved, reportError, onMoveTask, onMoveTaskBefore, onMoveTaskAfter,
  onChangeTaskPriority, onChangeTaskStartDate, onChangeTaskDueDate,
  onDuplicateTask, onSaveTaskTemplate, onArchiveTask, onDeleteTask,
}: Omit<TaskWorkItemProps, 'detailsOpen' | 'selected' | 'onOpenDetails' | 'onSelect'> & QuickActions) {
  return (
    <>
      {immediateSubtaskCount > 0 && (
        <span aria-label={`Subtask count for ${task.title}`}>
          {immediateSubtaskCount} {immediateSubtaskCount === 1 ? 'subtask' : 'subtasks'}
        </span>
      )}
      {manualSort && viewMode === 'list' && (onMoveTaskBefore || onMoveTaskAfter) ? (
        <RelativeReorder compact label={`task ${task.title}`}
          getCandidates={() => projectTasks.filter(candidate => candidate.id !== task.id &&
            sameScope(candidate, task))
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
      {manualSort && onMoveTask && (['up', 'down'] as const).map(direction => (
        <button key={direction} type="button" className="row-step" aria-label={`Move task ${task.title} ${direction}`}
          onClick={() => {
            const peers = projectTasks.filter(item => sameScope(item, task))
            const neighbor = peers[peers.indexOf(task) + (direction === 'up' ? -1 : 1)]
            if (!neighbor) {return}
            const move = direction === 'up' ? onMoveTaskBefore : onMoveTaskAfter
            const result = move ? move(task.id, neighbor.id) : onMoveTask(task.id, direction)
            if (result !== false) {onReordered(`Moved ${task.title} ${direction}`)}
          }}>
          {direction === 'up' ? '↑' : '↓'}
        </button>
      ))}
      {parentTask ? (
        <span>Subtask of {parentTask.title}</span>
      ) : null}

      <TaskQuickFields task={task} viewMode={viewMode} board={board} canChangeStatus={canChangeStatus}
        onChangeTaskPriority={onChangeTaskPriority} onChangeTaskStartDate={onChangeTaskStartDate}
        onChangeTaskDueDate={onChangeTaskDueDate} />
      <TaskActionDisclosure menuRef={menuRef} onInspect={onInspect} onRename={onRename} task={task} onDuplicateTask={onDuplicateTask}
        onSaveTaskTemplate={onSaveTaskTemplate} onArchiveTask={onArchiveTask}
        onDeleteTask={onDeleteTask} reportError={reportError}
        onTaskRemoved={onTaskRemoved} />
    </>
  )
}

type QuickFields = Pick<TaskWorkItemProps, 'task' | 'viewMode' | 'board' | 'canChangeStatus'
  | 'onChangeTaskPriority' | 'onChangeTaskStartDate' | 'onChangeTaskDueDate'>

export function TaskQuickFields({
  task, viewMode, board, canChangeStatus, onChangeTaskPriority, onChangeTaskStartDate,
  onChangeTaskDueDate, inspector = false,
}: QuickFields & { inspector?: boolean }) {
  const [datesOpen, setDatesOpen] = useState(false)
  const onBoard = !inspector && viewMode === 'board'
  const inDetails = inspector || (!onBoard && viewMode !== 'list')
  const prefix = inspector ? 'inspector-' : ''
  const suffix = inspector ? ' in details' : ''
  const previewDate = task.dueDate ?? task.startDate
  const dates = (!onBoard || datesOpen) && (
    <>
      {onChangeTaskStartDate ? (
        <div className="task-quick-field task-date" data-placeholder={task.startDate ? undefined : 'Set start date'}>
          <label htmlFor={`${prefix}task-start-date-${task.id}`}>
            Start date
          </label>
          <input
            id={`${prefix}task-start-date-${task.id}`}
            aria-label={`Start date${suffix} for ${task.title}`}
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
        <div className="task-quick-field task-date" data-placeholder={task.dueDate ? undefined : 'Set due date'}>
          <label htmlFor={`${prefix}task-due-date-${task.id}`}>
            Due date
          </label>
          <input
            id={`${prefix}task-due-date-${task.id}`}
            aria-label={`Due date${suffix} for ${task.title}`}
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
      <div className="task-quick-fields">
        {canChangeStatus && (
          <label className="task-quick-field">
            {inDetails && 'Status'}
            <select
              id={`${prefix}task-status-${task.id}`}
              aria-label={`Status${suffix} for ${task.title}`}
              aria-describedby={onBoard ? `board-keyboard-help-${task.projectId}` : undefined}
              value={task.status}
              onChange={event => selectValue(event.target.value, taskStatuses, status => board.select(task, status, onBoard))}
            >
              <option value="todo">To do</option>
              <option value="doing">Doing</option>
              <option value="done">Done</option>
            </select>
          </label>
        )}

        {onChangeTaskPriority ? (
          <label className="task-quick-field">
            {inDetails && 'Priority'}
            <WorkspaceIcon name="flag" />
            <select
              id={`${prefix}task-priority-${task.id}`}
              aria-label={`Priority${suffix} for ${task.title}`}
              value={task.priority}
              onChange={(event) =>
                selectValue(event.target.value, taskPriorities, priority => onChangeTaskPriority(task.id, priority))
              }
            >
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
            </select>
          </label>
        ) : null}

        {onBoard && (onChangeTaskStartDate || onChangeTaskDueDate) ? (
          <details className="board-dates" onToggle={event => setDatesOpen(event.currentTarget.open)}>
            <summary aria-label={`Dates${suffix} for ${task.title}`} title={previewDate}
              aria-description={previewDate && `${task.dueDate ? 'Due' : 'Starts'} ${previewDate}`}>
              <WorkspaceIcon name="calendar" />
              {previewDate ? `${task.dueDate ? 'Due' : 'Starts'} ${cardDate.format(new Date(previewDate))}` : 'Set dates'}
            </summary>
            {dates}
          </details>
        ) : dates}
      </div>
  )
}
