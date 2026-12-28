import { useRef, useState } from 'react'
import { DashboardTasks } from './DashboardTasks'
import type { ReportSource } from './DashboardTasks'
import type { ReportScope } from './domain/reporting'
import { WorkspaceIcon } from './WorkspaceIcon'
import type { DashboardDistributionItem, DashboardViewModel } from './domain/dashboard'

export interface DashboardPanelProps {
  dashboard: DashboardViewModel
  source?: ReportSource
}

function formatPercent(value: number): string {
  const rounded = Number(value.toFixed(1))
  return `${rounded}%`
}

type Metric = (scope: ReportScope, label: string, value: string | number, showLabel?: boolean) => React.JSX.Element

function Distribution({ title, items, metric }: {
  metric: Metric
  title: string
  items: Array<DashboardDistributionItem<'todo' | 'doing' | 'done' | 'low' | 'normal' | 'high'>>
}) {
  return (
    <section className="distribution" aria-label={title}>
      <h3>{title}</h3>
      <div className="distribution-chart" aria-hidden="true">
        {items.map(item => <span key={item.key} style={{ flexGrow: item.count, background: `var(--${item.key})` }} />)}
      </div>
      {items.map(item => (
        <p key={item.key}>
          <span aria-hidden="true" style={{ background: `var(--${item.key})` }} />
          {metric(item.key, item.label, `${item.count} (${formatPercent(item.percent)})`, true)}
        </p>
      ))}
    </section>
  )
}

export function DashboardPanel({ dashboard, source }: DashboardPanelProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [selection, setSelection] = useState<{ scope: ReportScope; label: string }>()
  const metric: Metric = (scope, label, value, showLabel) => {
    const content = showLabel ? <><span>{label}</span><strong>{value}</strong></> : value
    if (!source) {return <span className="report-metric">{content}</span>}
    return (
      <button type="button" className="report-metric" aria-haspopup="dialog"
        aria-description={String(value)} aria-label={`Show tasks: ${label}`} onClick={() => {
          setSelection({ scope, label })
          dialog.current?.showModal()
        }}>{content}</button>
    )
  }

  return (
    <section id="workspace-dashboard" tabIndex={-1} aria-labelledby="dashboard-heading">
      <header className="collection-heading">
        <h2 id="dashboard-heading">Dashboard</h2>
        <a href="#workspace-goals" className="goals-link"><WorkspaceIcon name="workspace-goals" /> Goals</a>
        <a href="#workspace-content">View tasks <WorkspaceIcon name="chevron" /></a>
      </header>
      <div aria-label="Dashboard KPIs">
        <article aria-label="Active Tasks">
          <h3>All tasks</h3>
          <p>{metric('active', 'Active Tasks', dashboard.kpis.activeTasks)}</p>
        </article>
        <article aria-label="Completed Tasks">
          <h3>Completed</h3>
          <p>{metric('done', 'Completed Tasks', dashboard.kpis.completedTasks)}
            <small>{formatPercent(dashboard.kpis.completionPercent)}</small>
          </p>
        </article>
        <article aria-label="Open Tasks">
          <h3>Open</h3>
          <p>{metric('open', 'Open Tasks', dashboard.kpis.openTasks)}</p>
        </article>
        <article aria-label="Overdue Tasks">
          <h3>Overdue</h3>
          <p>{metric('overdue', 'Overdue Tasks', dashboard.kpis.overdueTasks)}</p>
        </article>
      </div>

      <section className="attention" aria-label="Due-date attention">
        <h3>Due dates</h3>
        <p className="attention-count">{metric('attention', 'Attention now', dashboard.attention.attentionNow, true)}</p>
        <p>{metric('dueToday', 'Due today', dashboard.attention.dueToday, true)}</p>
        <p>{metric('upcoming', 'Upcoming', dashboard.attention.upcoming, true)}</p>
        <p>{metric('unscheduled', 'Unscheduled', dashboard.attention.unscheduled, true)}</p>
      </section>
      <Distribution metric={metric} title="Task status" items={dashboard.taskStatus} />
      <Distribution metric={metric} title="Task priority" items={dashboard.taskPriority} />

      <section className="progress-list projects" aria-label="Project progress">
        <h3>Project progress</h3>
        {dashboard.projects.length === 0 ? <p>No active Projects</p> : null}
        <div>
          {dashboard.projects.map((project) => (
            <p key={project.projectId}>
              {metric({ projectId: project.projectId }, project.projectName,
                `${project.projectName}: ${project.doneTasks} / ${project.totalTasks} (${formatPercent(project.completionPercent)})`)}
              <progress aria-label={project.projectName} max={100} value={project.completionPercent} />
            </p>
          ))}
        </div>
      </section>

      {dashboard.goals.length > 0 && <section className="progress-list" aria-label="Goal progress">
        <h3>Goal progress</h3>
        <div>
          {dashboard.goals.map((goal) => (
            <p key={goal.goalId}>
              {goal.goalName}: {goal.currentValue} / {goal.targetValue} ({formatPercent(goal.percent)})
              <progress aria-label={goal.goalName} max={100} value={goal.percent} />
            </p>
          ))}
        </div>
      </section>}
      {source && (
        <dialog ref={dialog} className="side-panel report-panel" closedby="any" aria-labelledby="report-title"
          onClose={() => setSelection(undefined)}>
          <header>
            <h2 id="report-title">{selection?.label}</h2>
            <button type="button" aria-label="Back to dashboard" onClick={() => dialog.current?.close()}>
              <WorkspaceIcon name="close" />
            </button>
          </header>
          {selection && <DashboardTasks source={source} scope={selection.scope} />}
        </dialog>
      )}
    </section>
  )
}
