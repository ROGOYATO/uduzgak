import { useState } from 'react'
import { ScheduleScale, scheduleGrid, dayDate, dayNumber } from './ScheduleScale'
import type { TaskTableRow } from './domain/task-table'
import type { TaskTimelineItem } from './domain/task-timeline'
import { TaskOpenButton } from './TaskWorkItem'

export interface RowInteraction {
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
              <td><span className="task-tag" data-status={row.status.toLowerCase().replace(' ', '')}>{row.status}</span></td>
              <td><span className="task-tag" data-priority={row.priority.toLowerCase()}>{row.priority}</span></td>
              <td>{row.dueDate}</td>
              <td>{row.list}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

type Period = 'Fit' | 'Week' | 'Month' | 'Year'

function periodBounds(anchor: number, period: Period) {
  const date = new Date(dayDate(anchor))
  if (period === 'Week') {
    const start = anchor - (date.getUTCDay() + 6) % 7
    return [start, Math.min(start + 6, dayNumber("9999-12-31"))]
  }
  date.setUTCDate(1)
  if (period === 'Year') {date.setUTCMonth(0)}
  const start = date.getTime() / 86_400_000
  date.setUTCMonth(date.getUTCMonth() + (period === 'Year' ? 12 : 1))
  return [start, date.getTime() / 86_400_000 - 1]
}

export function TaskTimelineView({ projectName, items, interaction }: {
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
  const [period, setPeriod] = useState<Period>('Fit')
  const [anchor, setAnchor] = useState<number>()
  const earliest = dated.reduce((day, range) => Math.min(day, range?.start ?? Infinity), Infinity)
  const latest = dated.reduce((day, range) => Math.max(day, range?.finish ?? -Infinity), -Infinity)
  const hasDates = Number.isFinite(earliest)
  const [first, last] = !hasDates || period === 'Fit' ? [earliest, latest] : periodBounds(anchor ?? earliest, period)
  const span = last - first + 1
  return (
    <div className="timeline-plot">
    {hasDates && <div className="date-actions" role="group" aria-label="Timeline range">
      {(['Fit', 'Week', 'Month', 'Year'] as const).map(value =>
        <button key={value} type="button" aria-pressed={period === value} onClick={() => {
          setAnchor(value === 'Fit' ? undefined : anchor ?? earliest)
          setPeriod(value)
        }}>{value}</button>)}
      {period !== 'Fit' && <>
        <button type="button" aria-label="Previous period" disabled={first <= dayNumber('0001-01-01')} onClick={() => setAnchor(first - 1)}>‹</button>
        <small aria-live="polite">{dayDate(first)} to {dayDate(last)}</small>
        <button type="button" aria-label="Next period" disabled={last >= dayNumber('9999-12-31')} onClick={() => setAnchor(last + 1)}>›</button>
      </>}
    </div>}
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
            </span> : <small>{dueDateLabel}</small>}
          </div>
          <span className="task-tag" data-status={task.status}>{task.status === 'todo' ? 'To do' : task.status === 'doing' ? 'Doing' : 'Done'}</span>
        </li>
      )})}
    </ol>
    </div>
  )
}
