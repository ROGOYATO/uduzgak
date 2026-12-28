import { useState } from 'react'
import { boardStatusLabel } from './BoardStatusInteraction'
import { reportTasks } from './domain/reporting'
import type { ReportScope } from './domain/reporting'
import type { TaskStatus } from './domain/task'
import { taskPageSize } from './domain/task-view-projections'
import type { WorkspaceState } from './domain/workspace'
import { selectValue, taskStatuses } from './select-value'
import { TaskPager } from './TaskPager'

export interface ReportSource {
  state: WorkspaceState
  reportDate: string
  changeStatus: (id: string, status: TaskStatus) => boolean
}

export function DashboardTasks({ source, scope }: { source: ReportSource; scope: ReportScope }) {
  const [requested, setPage] = useState(1)
  const [failed, setFailed] = useState(false)
  const { state, reportDate, changeStatus } = source
  const tasks = reportTasks(state, reportDate, scope)
  const projects = new Map(state.projects.map(project => [project.id, project.name]))
  const pageCount = Math.max(1, Math.ceil(tasks.length / taskPageSize))
  const page = Math.min(requested, pageCount)
  return (
    <>
      {failed && <p role="alert">Status was not saved. Check the workspace error and try again.</p>}
      <ul key={page}>
        {!tasks.length && <li>No matching tasks</li>}
        {tasks.slice((page - 1) * taskPageSize, page * taskPageSize).map(task => (
          <li key={task.id}>
            <div>
              <strong>{task.title}</strong>
              <small>{projects.get(task.projectId)}</small>
              <small>{task.dueDate ?? 'No due date'} · {task.priority} priority</small>
            </div>
            <select aria-label={`Report status for ${task.title}`} value={task.status}
              onChange={event => selectValue(event.target.value, taskStatuses, status => setFailed(!changeStatus(task.id, status)))}>
              {taskStatuses.map(status => <option key={status} value={status}>{boardStatusLabel(status)}</option>)}
            </select>
          </li>
        ))}
      </ul>
      <TaskPager label="Report page" count={tasks.length} page={page} pageCount={pageCount} onChange={setPage} />
    </>
  )
}
