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

type Metric = (scope: ReportScope, label: string, content: string | number) => string | number | React.JSX.Element

function Distribution({ title, items, metric }: {
  metric: Metric
  title: string
  items: Array<DashboardDistributionItem<'todo' | 'doing' | 'done' | 'low' | 'normal' | 'high'>>
}) {
  let end = 0
  const segments = []
  for (const item of items) {
    const start = end
    end += item.percent
    segments.push(`var(--${item.key}) ${start}% ${end}%`)
  }
  const total = items.reduce((sum, item) => sum + item.count, 0)

  return (
    <section aria-label={title}>
      <h3>{title}</h3>
      <div className="distribution">
        <div aria-hidden="true" className="distribution-chart"
          style={{ backgroundImage: total ? `conic-gradient(${segments.join(',')})` : undefined }}>
          <strong>{total}</strong>
        </div>
        <div>
          {items.map(item => (
            <p key={item.key}>
              <span aria-hidden="true" style={{ backgroundColor: `var(--${item.key})` }} />
              {metric(item.key, item.label, `${item.label}: ${item.count} (${formatPercent(item.percent)})`)}
            </p>
          ))}
        </div>
      </div>
    </section>
  )
}

export function DashboardPanel({ dashboard, source }: DashboardPanelProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [selection, setSelection] = useState<{ scope: ReportScope; label: string }>()
  const metric: Metric = (scope, label, content) => source ? (
    <button type="button" className="report-metric" aria-haspopup="dialog"
      aria-description={String(content)} aria-label={`Show tasks: ${label}`} onClick={() => {
        setSelection({ scope, label })
        dialog.current?.showModal()
      }}>{content}</button>
  ) : content

  return (
    <section id="workspace-dashboard" tabIndex={-1} aria-labelledby="dashboard-heading">
      <header className="collection-heading">
        <h2 id="dashboard-heading">Dashboard</h2>
        <a href="#workspace-goals" className="goals-link"><WorkspaceIcon name="workspace-goals" /> Goals</a>
        <a href="#workspace-content">View tasks <WorkspaceIcon name="chevron" /></a>
      </header>
      <div aria-label="Dashboard KPIs">
        <article aria-label="Active Tasks">
          <h3>Active Tasks</h3>
          <p>{metric('active', 'Active Tasks', dashboard.kpis.activeTasks)}</p>
        </article>
        <article aria-label="Completed Tasks">
          <h3>Completed Tasks</h3>
          <p>{metric('done', 'Completed Tasks', dashboard.kpis.completedTasks)}</p>
        </article>
        <article aria-label="Open Tasks">
          <h3>Open Tasks</h3>
          <p>{metric('open', 'Open Tasks', dashboard.kpis.openTasks)}</p>
        </article>
        <article aria-label="Completion">
          <h3>Completion</h3>
          <p>{formatPercent(dashboard.kpis.completionPercent)}</p>
          <span aria-hidden="true" className="completion-ring" style={{ backgroundImage: `conic-gradient(var(--accent) ${dashboard.kpis.completionPercent}%, var(--line) 0)` }} />
        </article>
        <article aria-label="Overdue Tasks">
          <h3>Overdue Tasks</h3>
          <p>{metric('overdue', 'Overdue Tasks', dashboard.kpis.overdueTasks)}</p>
        </article>
      </div>

      <Distribution metric={metric} title="Task status" items={dashboard.taskStatus} />
      <Distribution metric={metric} title="Task priority" items={dashboard.taskPriority} />

      <section className="attention" aria-label="Due-date attention">
        <h3>Due-date attention</h3>
        <p className="attention-count">{metric('attention', 'Attention now', `Attention now: ${dashboard.attention.attentionNow}`)}</p>
        <div>
          <p>{metric('overdue', 'Overdue', `Overdue: ${dashboard.attention.overdue}`)}</p>
          <p>{metric('dueToday', 'Due today', `Due today: ${dashboard.attention.dueToday}`)}</p>
          <p>{metric('upcoming', 'Upcoming', `Upcoming: ${dashboard.attention.upcoming}`)}</p>
          <p>{metric('unscheduled', 'Unscheduled', `Unscheduled: ${dashboard.attention.unscheduled}`)}</p>
          <p>{metric('open', 'Total open', `Total open: ${dashboard.attention.totalOpen}`)}</p>
        </div>
      </section>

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
