import { useState } from "react"
import { TaskRowHeading } from './TaskCompactViews'
import type { RowInteraction } from './TaskCompactViews'
import type { TaskCalendarSection } from './domain/task-calendar'

export function TaskCalendarView({ sections, interaction }: {
  sections: ReadonlyArray<TaskCalendarSection>
  interaction: RowInteraction
}) {
  const [today] = useState(() => new Date().toLocaleDateString('sv-SE'))
  const months = new Map<string, Array<TaskCalendarSection>>()
  for (const section of sections) {
    if (section.key === 'undated') {continue}
    const month = section.key.slice(0, 7)
    const days = months.get(month) ?? []
    days.push(section)
    months.set(month, days)
  }

  function dayTasks(section: TaskCalendarSection) {
    return (
      <ul className="calendar-tasks">
        {section.tasks.map(task => (
          <li key={task.id} data-status={task.status} aria-label={`${section.label} calendar task ${task.title}`}>
            <TaskRowHeading taskId={task.id} title={task.title} interaction={interaction} />
          </li>
        ))}
      </ul>
    )
  }

  const undated = sections.find(section => section.key === 'undated')
  return (
    <div className="task-calendar">
      {[...months].map(([month, days]) => {
        const first = new Date(`${month}-01T00:00:00Z`)
        const offset = (first.getUTCDay() + 6) % 7
        const last = new Date(first)
        last.setUTCMonth(last.getUTCMonth() + 1, 0)
        const byDate = new Map(days.map(day => [day.key, day]))
        return (
          <div key={month} className="calendar-month">
            <h3>{first.toLocaleDateString('en', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</h3>
            <div className="calendar-grid">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => (
                <span key={day} className="calendar-weekday">{day}</span>
              ))}
              {Array.from({ length: offset }, (_, i) => <div key={i} className="calendar-blank" aria-hidden="true" />)}
              {Array.from({ length: last.getUTCDate() }, (_, i) => {
                const date = `${month}-${String(i + 1).padStart(2, '0')}`
                const section = byDate.get(date)
                return (
                  <div key={date} aria-current={date === today ? 'date' : undefined} className={`calendar-day${section ? ' calendar-day-populated' : ''}`}>
                    {section ? (
                      <>
                        <h4 aria-label={date}><time dateTime={date}>{i + 1}</time></h4>
                        {dayTasks(section)}
                      </>
                    ) : <span aria-label={date}>{i + 1}</span>}
                  </div>
                )
              })}
              {Array.from({ length: (7 - (offset + last.getUTCDate()) % 7) % 7 }, (_, i) =>
                <div key={`end-${i}`} className="calendar-blank" aria-hidden="true" />)}
            </div>
          </div>
        )
      })}
      {undated ? <div className="calendar-undated"><h3>{undated.label}</h3>{dayTasks(undated)}</div> : null}
    </div>
  )
}
