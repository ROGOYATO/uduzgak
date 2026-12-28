import { DueDateMenu } from './TaskFieldMenu'
import { boardStatusLabel } from './BoardStatusInteraction'
import { ScheduleScale, useScheduleRange, scheduleGrid, dayDate, dayNumber } from './ScheduleScale'
import { TaskRowHeading } from './TaskRowHeading'
import type { RowInteraction } from './TaskRowHeading'
import { GanttResourceSummary } from './GanttResourceSummary'
import { GanttResourceDates } from './GanttResourceDates'
import { GanttCriticalSummary } from './GanttCriticalSummary'
import { GanttWorkingSummary } from './GanttWorkingSummary'
import type { GanttInteraction } from './GanttInteraction'
import type { Task } from './domain/task'
import type { TaskRelationship } from './domain/task-relationship'
import {
  createTaskGanttDependencyEdges, createTaskGanttItems, createTaskGanttBaselineComparison,
  createTaskGanttCriticalPath, createTaskGanttScheduleConflicts,
  createTaskGanttWorkingCriticalPath, createTaskGanttWorkingDateProjection,
} from './domain/task-gantt'
import { createTaskGanttResourceOverview } from './domain/task-gantt-resource-overview'
import { createTaskGanttOverviewSelection } from './domain/task-gantt-overview-selection'

export function GanttProjectOverview({ projectName, tasks, start, end, pageTasks, relationships, gantt, interaction }: {
  start?: string
  end?: string
  projectName: string
  tasks: Array<Task>
  pageTasks: Array<Task>
  relationships: Array<TaskRelationship>
  gantt: GanttInteraction
  interaction: RowInteraction
}) {
  const {
    criticalOnly: ganttOverviewCriticalOnly,
    workingCriticalOnly: ganttOverviewWorkingCriticalOnly,
    showLogicalOffsets: ganttShowLogicalOffsets,
    showWorkingDays: ganttShowWorkingDays,
    showProjectedDates: ganttShowProjectedWorkingDates,
    sundayThursday: ganttSundayThursdayWeek,
    nonWorkingDates: ganttNonWorkingDates,
  } = gantt.controls
  const ganttWorkingWeekdays = gantt.workingWeekdays
  const ganttItems = createTaskGanttItems(tasks)
  const ganttDependencyEdges = createTaskGanttDependencyEdges(
    tasks,
    relationships,
  )
  const ganttCriticalPath = createTaskGanttCriticalPath(tasks, relationships)
  const ganttCriticalRows = new Map(
    (ganttCriticalPath?.rows ?? []).map((row) => [row.taskId, row] as const),
  )
  const ganttWorkingPath = ganttShowWorkingDays
    ? createTaskGanttWorkingCriticalPath(tasks, relationships, ganttNonWorkingDates, ganttWorkingWeekdays)
    : null
  const ganttResourceOverview = createTaskGanttResourceOverview(tasks, relationships, ganttNonWorkingDates, ganttWorkingWeekdays)
  const ganttResourcePlan = ganttResourceOverview?.plan ?? null
  const ganttResourceRows = new Map((ganttResourcePlan?.rows ?? []).map(row => [row.taskId, row] as const))
  const ganttWorkingRows = new Map(
    (ganttWorkingPath?.rows ?? []).map((row) => [row.taskId, row] as const),
  )
  const ganttAnchorDate = tasks
    .flatMap(task => task.startDate !== undefined && task.dueDate !== undefined ? [task.startDate] : [])
    .sort()[0]
  const ganttResourceForecast = ganttResourceOverview?.forecast ?? null
  const ganttResourceDatesByTask = new Map((ganttResourceForecast?.rows ?? []).map(row => [row.taskId, row] as const))
  const ganttProjectedWorkingDates = ganttShowWorkingDays && ganttShowProjectedWorkingDates && ganttAnchorDate
    ? createTaskGanttWorkingDateProjection(
        tasks, relationships, ganttAnchorDate, ganttNonWorkingDates, ganttWorkingWeekdays,
      )
    : null
  const ganttProjectedWorkingRows = new Map(
    (ganttProjectedWorkingDates?.rows ?? []).map((row) => [row.taskId, row] as const),
  )
  const { items: ganttOverviewItems, edges: ganttOverviewEdges } = createTaskGanttOverviewSelection(
    ganttItems,
    ganttDependencyEdges,
    new Set([...ganttCriticalRows.values()].flatMap(row => row.isCritical ? [row.taskId] : [])),
    new Set([...ganttWorkingRows.values()].flatMap(row => row.isCritical ? [row.taskId] : [])),
    ganttOverviewCriticalOnly,
    ganttOverviewWorkingCriticalOnly,
  )
  const ganttScheduleConflicts = createTaskGanttScheduleConflicts(tasks, relationships)
  const ganttTaskNames = new Map(tasks.map((task) => [task.id, task.title] as const))
  const earliest = start ? dayNumber(start) : Infinity
  const latest = end ? dayNumber(end) : -Infinity
  const { first, last, span, controls, fit } = useScheduleRange(earliest, latest)
  const byId = new Map(ganttOverviewItems.map(item => [item.task.id, item]))
  const pageItems = pageTasks.flatMap(task => byId.get(task.id) ?? [])
  const hiddenTasks = pageTasks.filter(task => !byId.has(task.id))

  return (
    <>
      <details className="analysis-panel" open={ganttShowLogicalOffsets || ganttShowWorkingDays}>
        <summary>Schedule analysis</summary>
      {ganttCriticalPath ? (
        <GanttCriticalSummary
          projectName={projectName}
          durationDays={ganttCriticalPath.durationDays}
          scheduledCount={ganttCriticalPath.rows.length}
        />
      ) : null}
      {ganttResourcePlan ? (
        <GanttResourceSummary
          projectName={projectName}
          plan={ganttResourcePlan}
          forecast={ganttResourceForecast}
        />
      ) : null}
      {ganttWorkingPath ? (
        <GanttWorkingSummary
          projectName={projectName}
          durationDays={ganttWorkingPath.durationDays}
          scheduledCount={ganttWorkingPath.rows.length}
          sundayThursday={ganttSundayThursdayWeek}
          excludedDateCount={ganttNonWorkingDates.length}
        />
      ) : null}
      </details>
      {controls}
      {fit && start && end ? (
        <div className="gantt-axis" aria-label="Timeline date range">
          <time dateTime={dayDate(first)}>{dayDate(first)}</time>
          <span>{span} {span === 1 ? 'day' : 'days'}</span>
          <time dateTime={dayDate(last)}>{dayDate(last)}</time>
        </div>
      ) : null}
      <ScheduleScale first={first} span={span} />
      <ol
        className="task-gantt-summary"
        aria-label={`Task timeline for ${projectName}`}
      >
        {pageItems.map((item) => {
          const finish = item.dueDate ?? item.startDate
          const endDay = finish ? dayNumber(finish) : -Infinity
          const startDay = finish ? Math.min(dayNumber(item.startDate ?? finish), endDay) : Infinity
          const dateLabel = item.isScheduled ? `${item.startDate} to ${item.dueDate}`
            : item.dueDate ?? (item.startDate ? `Starts ${item.startDate}` : 'No due date')
          const visibleStart = Math.max(startDay, first)
          const visibleEnd = Math.min(endDay, last)
          const visibleDays = visibleEnd - visibleStart + 1
          const duration = endDay - startDay + 1
          const criticalRow = ganttCriticalRows.get(item.task.id)
          const resourceRow = ganttResourceRows.get(item.task.id)
          const workingRow = ganttWorkingRows.get(item.task.id)
          const projectedRow = ganttProjectedWorkingRows.get(item.task.id)

          return (
            <li
              key={item.task.id}
              data-status={item.task.status}
              className={criticalRow?.isCritical ? 'task-gantt-critical' : undefined}
              aria-label={`${dateLabel} timeline item ${item.task.title}`}
            >
              <TaskRowHeading taskId={item.task.id} title={item.task.title} interaction={interaction} />
              <span className="task-tag" data-status={item.task.status}>{boardStatusLabel(item.task.status)}</span>
              {visibleDays > 0 ? (
                <div className="gantt-track" style={scheduleGrid(span)} aria-label={`Move schedule for ${item.task.title}`}
                  onDragOver={event => {
                    if (item.isScheduled && gantt.canSchedule && event.dataTransfer.types.includes('application/x-uduzgak-gantt-task')) {
                      event.preventDefault()
                    }
                  }}
                  onDrop={event => {
                    event.preventDefault()
                    if (!gantt.canSchedule || event.dataTransfer.getData('application/x-uduzgak-gantt-task') !== item.task.id
                      || !item.startDate || !item.dueDate) {return}
                    const rect = event.currentTarget.getBoundingClientRect()
                    if (rect.width <= 0) {return}
                    const grabOffset = Number(event.dataTransfer.getData('application/x-uduzgak-gantt-offset'))
                    if (!Number.isFinite(grabOffset)) {return}
                    const offset = Math.floor((event.clientX - rect.left) / rect.width * span) - grabOffset
                    const start = fit ? first + Math.max(0, Math.min(span - duration, offset)) : first + offset
                    if (start < dayNumber('0001-01-01') || start + duration - 1 > dayNumber('9999-12-31')) {return}
                    gantt.applySchedule(item.task.id, dayDate(start), dayDate(start + duration - 1))
                  }}>
                  <span className="gantt-bar" draggable={item.isScheduled && gantt.canSchedule}
                    aria-label={`Schedule bar for ${item.task.title}`}
                    data-short={visibleDays / span < (item.isScheduled ? 0.15 : 0.42)}
                    data-end={visibleStart - first > span / 2}
                    title={item.isScheduled && gantt.canSchedule ? dateLabel + ' · Drag to move' : dateLabel}
                    onDragStart={event => {
                      const rect = event.currentTarget.getBoundingClientRect()
                      if (!item.startDate || !item.dueDate) {return}
                      const offset = rect.width > 0 ? Math.min(visibleDays - 1, Math.max(0,
                        Math.floor((event.clientX - rect.left) / rect.width * visibleDays))) : 0
                      event.dataTransfer.setData('application/x-uduzgak-gantt-task', item.task.id)
                      event.dataTransfer.setData('application/x-uduzgak-gantt-offset', String(offset + visibleStart - startDay))
                      event.dataTransfer.effectAllowed = 'move'
                    }}
                    style={{
                      insetInlineStart: `${(visibleStart - first) / span * 100}%`,
                      width: `${visibleDays / span * 100}%`,
                    }}>
                    <span aria-hidden="true">{item.isScheduled ? `${duration}d` : dateLabel}</span>
                  </span>
                </div>
              ) : null}
              {visibleDays <= 0 && (!finish && interaction.onChangeTaskDueDate
                ? <DueDateMenu id={item.task.id} title={item.task.title} onChange={interaction.onChangeTaskDueDate} />
                : <small className="no-schedule">{dateLabel}</small>)}
              <div className="gantt-row-metadata">
                <GanttResourceDates taskTitle={item.task.title} dates={ganttResourceDatesByTask.get(item.task.id)} />
                {resourceRow && resourceRow.resourceWaitDays > 0 ? (
                  <span aria-label={`Gantt resource wait for ${item.task.title}`}>
                    {resourceRow.resourceWaitDays} working days waiting for an assigned person
                  </span>
                ) : null}
                {resourceRow ? (
                  <span aria-label={`Gantt resource slot for ${item.task.title}`}>
                    {resourceRow.earliestStart}–{resourceRow.earliestFinish} logical working-day slots
                  </span>
                ) : null}
                {criticalRow ? (
                  <span aria-label={`Critical path status for ${item.task.title}`}>
                    {criticalRow.isCritical
                      ? 'Critical (0 days slack)'
                      : `Not critical (${criticalRow.slackDays} days slack)`}
                  </span>
                ) : null}
                {workingRow ? (
                  <span aria-label={`Gantt working-day status for ${item.task.title}`}>
                    {workingRow.isCritical
                      ? 'Critical (0 working days slack)'
                      : `Not critical (${workingRow.slackDays} working days slack)`}
                  </span>
                ) : null}
                {projectedRow ? (
                  <span aria-label={`Gantt projected working dates for ${item.task.title}`}>
                    {`Earliest ${projectedRow.earliestStartDate} to ${projectedRow.earliestFinishDate}; latest ${projectedRow.latestStartDate} to ${projectedRow.latestFinishDate} (derived, not saved)`}
                  </span>
                ) : null}
                {ganttShowLogicalOffsets && criticalRow ? (
                  <span aria-label={`Gantt logical offsets for ${item.task.title}`}>
                    {`Earliest ${criticalRow.earliestStart} to ${criticalRow.earliestFinish} days; latest ${criticalRow.latestStart} to ${criticalRow.latestFinish} days`}
                  </span>
                ) : null}
                {item.task.isMilestone ? <span>Milestone</span> : null}
                {item.task.ganttBaseline ? (
                  <span>Baseline {createTaskGanttBaselineComparison(item.task)}</span>
                ) : null}
                {item.isScheduled ? (
                  <span>{item.startDate} to {item.dueDate}</span>
                ) : (
                  <span>Unscheduled</span>
                )}
              </div>
            </li>
          )
        })}
      </ol>
      {hiddenTasks.length > 0 ? (
        <div className="gantt-excluded">
          <h3>Outside critical-path filter</h3>
          <ul>{hiddenTasks.map((task) => (
            <li key={task.id}><TaskRowHeading taskId={task.id} title={task.title} interaction={interaction} /></li>
          ))}</ul>
        </div>
      ) : null}
      {ganttOverviewEdges.length > 0 ? (
        <ol
          className="task-gantt-dependency-lines"
          aria-label={`Gantt dependencies for ${projectName}`}
        >
          {ganttOverviewEdges.map((edge) => (
            <li
              key={edge.relationshipId}
              className="task-gantt-dependency-line"
              aria-label={`Gantt dependency ${edge.directionLabel}`}
            >
              {edge.directionLabel}
            </li>
          ))}
        </ol>
      ) : null}
      {ganttScheduleConflicts.length > 0 ? (
        <div className="task-gantt-schedule-warning">
          <p>{`${ganttScheduleConflicts.length} Gantt dependency schedule conflict${ganttScheduleConflicts.length === 1 ? '' : 's'}`}</p>
          <ul aria-label={`Gantt schedule conflicts for ${projectName}`}>
            {ganttScheduleConflicts.map((conflict) => (
              <li key={`${conflict.sourceTaskId}-${conflict.targetTaskId}`}>
                {`${ganttTaskNames.get(conflict.sourceTaskId)} ends ${conflict.sourceFinishDate}; ${ganttTaskNames.get(conflict.targetTaskId)} starts ${conflict.targetStartDate}`}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  )
}
