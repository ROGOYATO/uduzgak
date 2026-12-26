import { WorkspaceIcon } from './WorkspaceIcon'
import type { DashboardDistributionItem, DashboardViewModel } from './domain/dashboard'

export interface DashboardPanelProps {
  dashboard: DashboardViewModel
}

function formatPercent(value: number): string {
  const rounded = Number(value.toFixed(1))
  return `${rounded}%`
}

function Distribution({ title, items }: {
  title: string
  items: Array<DashboardDistributionItem<string>>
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
              {item.label}: {item.count} ({formatPercent(item.percent)})
            </p>
          ))}
        </div>
      </div>
    </section>
  )
}

export function DashboardPanel({ dashboard }: DashboardPanelProps) {
  return (
    <section id="workspace-dashboard" tabIndex={-1} aria-labelledby="dashboard-heading">
      <header className="collection-heading">
        <h2 id="dashboard-heading">Dashboard</h2>
        <a href="#workspace-content">View tasks <WorkspaceIcon name="chevron" /></a>
      </header>
      <div aria-label="Dashboard KPIs">
        <article aria-label="Active Tasks">
          <h3>Active Tasks</h3>
          <p>{dashboard.kpis.activeTasks}</p>
        </article>
        <article aria-label="Completed Tasks">
          <h3>Completed Tasks</h3>
          <p>{dashboard.kpis.completedTasks}</p>
        </article>
        <article aria-label="Open Tasks">
          <h3>Open Tasks</h3>
          <p>{dashboard.kpis.openTasks}</p>
        </article>
        <article aria-label="Completion">
          <h3>Completion</h3>
          <p>{formatPercent(dashboard.kpis.completionPercent)}</p>
          <span aria-hidden="true" className="completion-ring" style={{ backgroundImage: `conic-gradient(var(--accent) ${dashboard.kpis.completionPercent}%, var(--line) 0)` }} />
        </article>
        <article aria-label="Overdue Tasks">
          <h3>Overdue Tasks</h3>
          <p>{dashboard.kpis.overdueTasks}</p>
        </article>
      </div>

      <Distribution title="Task status" items={dashboard.taskStatus} />
      <Distribution title="Task priority" items={dashboard.taskPriority} />

      <section className="attention" aria-label="Due-date attention">
        <h3>Due-date attention</h3>
        <p className="attention-count">Attention now: {dashboard.attention.attentionNow}</p>
        <div>
          <p>Overdue: {dashboard.attention.overdue}</p>
          <p>Due today: {dashboard.attention.dueToday}</p>
          <p>Upcoming: {dashboard.attention.upcoming}</p>
          <p>Unscheduled: {dashboard.attention.unscheduled}</p>
          <p>Total open: {dashboard.attention.totalOpen}</p>
        </div>
      </section>

      <section className="progress-list projects" aria-label="Project progress">
        <h3>Project progress</h3>
        {dashboard.projects.length === 0 ? <p>No active Projects</p> : null}
        <div>
          {dashboard.projects.map((project) => (
            <p key={project.projectId}>
              {project.projectName}: {project.doneTasks} / {project.totalTasks} ({formatPercent(project.completionPercent)})
              <progress aria-label={project.projectName} max={100} value={project.completionPercent} />
            </p>
          ))}
        </div>
      </section>

      <section className="progress-list" aria-label="Goal progress">
        <h3>Goal progress <a href="#workspace-goals">View goals <WorkspaceIcon name="chevron" /></a></h3>
        {dashboard.goals.length === 0 ? <p>No Goals</p> : null}
        <div>
          {dashboard.goals.map((goal) => (
            <p key={goal.goalId}>
              {goal.goalName}: {goal.currentValue} / {goal.targetValue} ({formatPercent(goal.percent)})
              <progress aria-label={goal.goalName} max={100} value={goal.percent} />
            </p>
          ))}
        </div>
      </section>
    </section>
  )
}
