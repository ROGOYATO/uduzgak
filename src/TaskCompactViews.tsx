import { TaskFieldMenu, DueDateMenu } from './TaskFieldMenu'
import { boardStatusLabel } from './BoardStatusInteraction'
import { taskStatuses, taskPriorities } from './select-value'
import type { TaskPriority, TaskStatus } from './domain/task'
import type { TaskWorkItemCommands } from './TaskWorkItem'
import { ScheduleScale, scheduleGrid, useScheduleRange, dayNumber } from './ScheduleScale'
import type { TaskTableRow } from './domain/task-table'
import type { TaskTimelineItem } from './domain/task-timeline'
import { TaskOpenButton } from './TaskWorkItem'

const priorityLabels: Record<TaskPriority, string> = { low: 'Low', normal: 'Normal', high: 'High' }

export interface RowInteraction extends Pick<TaskWorkItemCommands, 'onChangeTaskPriority' | 'onChangeTaskDueDate'> {
  onStatus?: (id: string, status: TaskStatus) => void
  selectedTaskId?: string
  selectedTaskIds: ReadonlySet<string>
  onSelectTask: (taskId: string, selected: boolean) => void
  onOpenTask: (taskId: string) => void
}

export function TaskRowHeading({ taskId, title, interaction }: {
  taskId: string
  title: string
  interaction: RowInteraction
}) {
  return (
    <div className="task-row-heading">
      <label className="task-row-selection">
        <input type="checkbox" aria-label={`Select task ${title}`}
          checked={interaction.selectedTaskIds.has(taskId)}
          onChange={event => interaction.onSelectTask(taskId, event.target.checked)} />
      </label>
      <TaskOpenButton taskId={taskId} title={title}
        detailsOpen={interaction.selectedTaskId === taskId}
        onOpenDetails={() => interaction.onOpenTask(taskId)} />
    </div>
  )
}

export function TaskTableView({ projectName, rows, interaction }: {
  projectName: string
  rows: ReadonlyArray<TaskTableRow>
  interaction: RowInteraction
}) {
  return (
    <div className="task-table-scroll" role="region" aria-label={`Scrollable task table for ${projectName}`} tabIndex={0}>
      <table className="task-table" aria-label={`Task table for ${projectName}`}>
        <thead>
          <tr>
            <th scope="col">Title</th>
            <th scope="col">Status</th>
            <th scope="col">Priority</th>
            <th scope="col">Due date</th>
            <th scope="col">List</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr key={row.taskId}>
              <td><TaskRowHeading taskId={row.taskId} title={row.title} interaction={interaction} /></td>
              <td>
                {interaction.onStatus ? (
                  <TaskFieldMenu label={`Change status for ${row.title}`} value={boardStatusLabel(row.status)} status={row.status}>
                    {close => taskStatuses.map(status => (
                      <button type="button" key={status} aria-pressed={status === row.status}
                        onClick={() => {interaction.onStatus?.(row.taskId, status); close()}}>
                        {boardStatusLabel(status)}
                      </button>
                    ))}
                  </TaskFieldMenu>
                ) : boardStatusLabel(row.status)}
              </td>
              <td>
                {interaction.onChangeTaskPriority ? (
                  <TaskFieldMenu label={`Change priority for ${row.title}`} value={priorityLabels[row.priority]} priority={row.priority}>
                    {close => taskPriorities.map(priority => (
                      <button type="button" key={priority} aria-pressed={priority === row.priority}
                        onClick={() => {if (interaction.onChangeTaskPriority?.(row.taskId, priority) !== false) {close()}}}>
                        {priorityLabels[priority]}
                      </button>
                    ))}
                  </TaskFieldMenu>
                ) : priorityLabels[row.priority]}
              </td>
              <td data-label="Due date">
                {interaction.onChangeTaskDueDate
                  ? <DueDateMenu id={row.taskId} title={row.title} date={row.dueDate}
                      onChange={interaction.onChangeTaskDueDate} />
                  : row.dueDate ?? 'No due date'}
              </td>
              <td data-label="List">{row.list}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function TaskTimelineView({ projectName, items, interaction, start, end }: {
  start?: string
  end?: string
  projectName: string
  items: ReadonlyArray<TaskTimelineItem>
  interaction: RowInteraction
}) {
  const dated = items.map(({ task }) => {
    const end = task.dueDate ?? task.startDate
    if (!end) {return null}
    const finish = dayNumber(end)
    return { start: Math.min(dayNumber(task.startDate ?? end), finish), finish }
  })
  const earliest = start ? dayNumber(start) : Infinity
  const latest = end ? dayNumber(end) : -Infinity
  const { first, last, span, controls } = useScheduleRange(earliest, latest, 'Timeline')
  return (
    <div className="timeline-plot">
    {controls}
    <ScheduleScale first={first} span={span} />
    <ol className="task-timeline" aria-label={`Task timeline for ${projectName}`}>
      {items.map(({ task, dueDateLabel }, index) => {
        const dates = dated[index]
        const range = dates && dates.finish >= first && dates.start <= last
          ? { start: Math.max(first, dates.start), finish: Math.min(last, dates.finish) } : null
        return (
        <li key={task.id} data-status={task.status} aria-label={`${dueDateLabel} timeline item ${task.title}`}>

          <TaskRowHeading taskId={task.id} title={task.title} interaction={interaction} />
          <div className="timeline-lane" style={range ? scheduleGrid(span) : undefined}>
            {range ? <span className="timeline-block" data-short={(range.finish - range.start + 1) / span < 0.28}
              data-end={(range.start - first) / span > 0.5} title={`${task.startDate ?? task.dueDate} · ${dueDateLabel}`}
              style={{ marginLeft: `${100 * (range.start - first) / span}%`, width: `${100 * (range.finish - range.start + 1) / span}%` }}>
              <time dateTime={task.dueDate ?? task.startDate}>{dueDateLabel}</time>
            </span> : !task.dueDate && interaction.onChangeTaskDueDate
              ? <DueDateMenu id={task.id} title={task.title} onChange={interaction.onChangeTaskDueDate} />
              : <small>{dueDateLabel}</small>}
          </div>
          <span className="task-tag" data-status={task.status}>{boardStatusLabel(task.status)}</span>
        </li>
      )})}
    </ol>
    </div>
  )
}
