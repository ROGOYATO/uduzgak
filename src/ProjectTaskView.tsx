import type { ComponentProps, ReactNode } from 'react'
import { BoardColumn, boardStatusLabel } from './BoardStatusInteraction'
import { GanttProjectOverview } from './GanttProjectOverview'
import { TaskCalendarView } from './TaskCalendarView'
import type { RowInteraction } from './TaskRowHeading'
import { TaskWorkItem } from './TaskWorkItem'
import { WorkflowBoard } from './WorkflowBoard'
import { WorkspaceIcon } from './WorkspaceIcon'
import type { Task } from './domain/task'
import type { useTaskPage } from './useTaskPage'

type ProjectSection = ReturnType<typeof useTaskPage>['sections'][number]
type ItemProps = Omit<ComponentProps<typeof TaskWorkItem>, 'detailsOpen' | 'selected' | 'onOpenDetails' | 'onSelect'>

export function ProjectHeading({ section, color }: { section: ProjectSection; color: string }) {
  const { project, tasks, projectSummary: { done, total } } = section
  return (
    <div className="project-headline">
      <h2><span className="project-dot" aria-hidden="true" style={{ backgroundColor: color }} />{project.name}</h2>
      <p className="project-summary">
        {total > 0 && <progress aria-hidden="true" value={done} max={total} />}
        {done} of {total} tasks done
      </p>
      <p className="project-visible-count">Showing {tasks.length} of {total} tasks</p>
      <a className="project-management-link" aria-label="Manage project" title="Manage project"
        aria-controls={`project-management-${project.id}`}
        onClick={event => {
          const panel = document.getElementById(`project-management-${project.id}`)
          if (!panel) {return}
          event.preventDefault()
          panel.setAttribute('open', '')
          panel.querySelector('summary')?.focus()
        }}
        href={`#project-management-${encodeURIComponent(project.id)}`}>
        <WorkspaceIcon name="settings" />
      </a>
    </div>
  )
}

interface ProjectTaskViewProps {
  section: ProjectSection
  interaction: RowInteraction
  itemProps: (task: Task) => ItemProps
  bulk: boolean
  grouped: boolean
  calendar: Pick<ComponentProps<typeof TaskCalendarView>, 'focus' | 'setFocus' | 'onDueDate'>
  schedule: Pick<ComponentProps<typeof GanttProjectOverview>, 'relationships' | 'gantt'>
  board: ItemProps['board']
  field: ItemProps['boardField']
  onChangeField: ItemProps['onChangeTaskCustomFieldValue']
  clearFilters?: () => void
}

export function ProjectTaskView({ section, interaction, itemProps, bulk, grouped, calendar, schedule,
  board, field, onChangeField, clearFilters }: ProjectTaskViewProps) {
  const { project, tasks, projection, projectSummary, onOtherPage } = section
  const otherPage = 'Matching tasks are on another page.'
  const focusedMonth = projection.mode === 'calendar' && calendar.focus && !onOtherPage
  if (!tasks.length && projection.mode !== 'board' && !focusedMonth) {
    return <p className="project-empty">{onOtherPage ? otherPage :
      projectSummary.total === 0 ? 'No tasks yet.' : 'No matching tasks.'}</p>
  }

  const listNames = projection.mode === 'list' && section.projectLists.length
    ? new Map(section.projectLists.map(list => [list.id, list.name])) : null

  function renderTask(task: Task): ReactNode {
    const selected = interaction.selectedTaskIds.has(task.id)
    if (bulk && projection.mode === 'list') {
      return (
        <li className="bulk-row" key={`task:${task.id}`}>
          <label>
            <input type="checkbox" id={`bulk-row-${task.id}`} aria-label={`Select task ${task.title}`}
              checked={selected} onChange={event => interaction.onSelectTask(task.id, event.target.checked)} />
            <span>{task.title}</span>
          </label>
          <span className="task-tag" data-status={task.status}>{boardStatusLabel(task.status)}</span>
        </li>
      )
    }
    return (
      <TaskWorkItem key={`task:${task.id}`} {...itemProps(task)} selected={selected}
        listName={listNames ? listNames.get(task.listId ?? '') ?? 'No list' : undefined}
        detailsOpen={interaction.selectedTaskId === task.id} onOpenDetails={() => interaction.onOpenTask(task.id)}
        onSelect={checked => {
          interaction.onSelectTask(task.id, checked)
          if (checked && projection.mode === 'list') {
            requestAnimationFrame(() => document.getElementById(`bulk-row-${task.id}`)?.focus({ preventScroll: true }))
          }
        }} />
    )
  }

  switch (projection.mode) {
    case 'calendar':
      return <TaskCalendarView {...calendar} sections={projection.sections} interaction={interaction} />
    case 'timeline':
      return <GanttProjectOverview {...schedule} projectName={project.name} tasks={projection.scheduleTasks} start={projection.start} end={projection.end} pageTasks={tasks} interaction={interaction} />
    case 'board':
      return (
        <>
          {clearFilters && (
            <button type="button" data-testid="board-reset-filters" title="Clear active Board task filters"
              aria-description="Clear filters while keeping the current view" onClick={clearFilters}>Show all Board tasks</button>
          )}
          <p role="status" aria-label="Board visible summary">{tasks.length} of {projectSummary.total} tasks visible</p>
          {onOtherPage && <p>{otherPage}</p>}
          <p id={`board-keyboard-help-${project.id}`}>Use the status selector to move tasks without dragging.</p>
          {field ? (
            <WorkflowBoard field={field} tasks={tasks} projectName={project.name} renderTask={renderTask}
              onChangeTaskCustomFieldValue={onChangeField} endDrag={board.endDrag} announce={board.setMessage} />
          ) : (
            <ul className="task-board" aria-label={`Board for ${project.name}`}>
              {projection.columns.map(column => (
                <BoardColumn key={column.key} projectId={project.id} status={column.key}
                  count={column.tasks.length} interaction={board}>
                  {column.tasks.map(renderTask)}
                </BoardColumn>
              ))}
            </ul>
          )}
        </>
      )
    case 'list':
      return (
        <>
          {!bulk && (
            <div className="list-labels" data-lists={!!listNames} aria-hidden="true">
              <span>Task name</span>{listNames && <span>List</span>}<span>Status</span><span>Priority</span><span>Start date</span><span>Due date</span>
            </div>
          )}
          <ul aria-label={`Task list for ${project.name}`}>
            {projection.groups.flatMap(bucket => [
              grouped && <li key={`group:${bucket.key}`}><h3>{bucket.label}</h3></li>,
              ...bucket.tasks.map(renderTask),
            ])}
          </ul>
        </>
      )
  }
}
