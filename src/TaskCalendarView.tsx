import { DueDateMenu } from './TaskFieldMenu'
import { useState } from 'react'
import { TaskRowHeading } from './TaskCompactViews'
import type { RowInteraction } from './TaskCompactViews'
import type { TaskCalendarSection } from './domain/task-calendar'

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const calendarDrag = 'application/x-uduzgak-calendar-task'

function shiftMonth(month: string, offset: number) {
  const date = new Date(month + '-01T00:00:00Z')
  date.setUTCMonth(date.getUTCMonth() + offset)
  return date.toISOString().slice(0, 7)
}

export function TaskCalendarView({ sections, interaction, onDueDate, focus, setFocus }: {
  focus: string
  setFocus: (month: string) => void
  onDueDate?: (id: string, date: string) => boolean | void
  sections: ReadonlyArray<TaskCalendarSection>
  interaction: RowInteraction
}) {
  const [today] = useState(() => new Date().toLocaleDateString('sv-SE'))
  const [target, setTarget] = useState('')
  const [notice, setNotice] = useState('')
  const months = new Map<string, Array<TaskCalendarSection>>()
  for (const section of sections) {
    if (section.key === 'undated') {continue}
    const month = section.key.slice(0, 7)
    const days = months.get(month) ?? []
    days.push(section)
    months.set(month, days)
  }

  const current = focus || months.keys().next().value || today.slice(0, 7)
  const visible = focus || !months.size ? new Map([[current, months.get(current) ?? []]]) : months

  function dayTasks(section: TaskCalendarSection) {
    return (
      <ul className="calendar-tasks">
        {section.tasks.map(task => (
          <li key={task.id} draggable={!!onDueDate}
            onDragStart={event => {
              event.dataTransfer.setData(calendarDrag, task.id)
              event.dataTransfer.effectAllowed = 'move'
            }}
            onDragEnd={() => setTarget('')}
            data-status={task.status} aria-label={`${section.label} calendar task ${task.title}`}>
            <TaskRowHeading taskId={task.id} title={task.title} interaction={interaction} />
            {!task.dueDate && interaction.onChangeTaskDueDate &&
              <DueDateMenu id={task.id} title={task.title} onChange={interaction.onChangeTaskDueDate} />}
          </li>
        ))}
      </ul>
    )
  }

  const undated = sections.find(section => section.key === 'undated')
  return (
    <div className="task-calendar">
      <div className="date-actions" role="group" aria-label="Calendar navigation">
        <div className="month-step">
          <button type="button" aria-label="Previous month" disabled={current === '0001-01'} onClick={() => setFocus(shiftMonth(current, -1))}>‹</button>
          <input type="month" aria-label="Go to month" min="0001-01" max="9999-12" value={current}
            onChange={event => {if (event.target.validity.valid && /^\d{4}-(0[1-9]|1[0-2])$/.test(event.target.value)) {setFocus(event.target.value)}}} />
          <button type="button" aria-label="Next month" disabled={current === '9999-12'} onClick={() => setFocus(shiftMonth(current, 1))}>›</button>
        </div>
        <button type="button" onClick={() => setFocus(today.slice(0, 7))}>Today</button>
        <button type="button" aria-pressed={!!focus} onClick={() => setFocus(current)}>Month</button>
        <button type="button" aria-pressed={!focus} onClick={() => setFocus('')}>All months</button>
        <small role="status">{notice}</small>
      </div>
      {[...visible].map(([month, days]) => {
        const first = new Date(`${month}-01T00:00:00Z`)
        const offset = (first.getUTCDay() + 6) % 7
        const last = new Date(first)
        last.setUTCMonth(last.getUTCMonth() + 1, 0)
        const byDate = new Map(days.map(day => [day.key, day]))
        return (
          <div key={month} className="calendar-month">
            <h3 className={visible.size === 1 ? 'sr' : undefined}>{first.toLocaleDateString('en', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</h3>
            {!days.length && <p>No tasks due this month.</p>}
            <div className="calendar-grid">
              {weekdays.map(day => (
                <span key={day} className="calendar-weekday">{day}</span>
              ))}
              {Array.from({ length: offset }, (_, i) => <div key={i} className="calendar-blank" aria-hidden="true" />)}
              {Array.from({ length: last.getUTCDate() }, (_, i) => {
                const date = `${month}-${String(i + 1).padStart(2, '0')}`
                const section = byDate.get(date)
                return (
                  <div key={date} data-drop={target === date}
                    onDragOver={event => {
                      if (!onDueDate || !event.dataTransfer.types.includes(calendarDrag)) {return}
                      event.preventDefault()
                      setTarget(date)
                    }}
                    onDragLeave={() => setTarget('')}
                    onDrop={event => {
                      event.preventDefault()
                      setTarget('')
                      const id = event.dataTransfer.getData(calendarDrag)
                      const task = sections.flatMap(day => day.tasks).find(item => item.id === id)
                      if (!task || !onDueDate || task.dueDate === date) {return}
                      if (task.startDate && date < task.startDate) {
                        setNotice('Choose a day on or after the start date.')
                        return
                      }
                      setNotice(onDueDate(id, date) === false ? 'Date unchanged' : 'Due ' + date)
                    }}
                    aria-current={date === today ? 'date' : undefined} className={`calendar-day${section ? ' calendar-day-populated' : ''}`}>
                    {section ? (
                      <>
                        <h4 aria-label={date}>
                          <time dateTime={date}>
                            <span className="agenda-weekday">{weekdays[(offset + i) % 7]} </span>{i + 1}
                          </time>
                          <span className="agenda-count">{section.total && section.total > section.tasks.length
                            ? `${section.tasks.length} of ${section.total}`
                            : `${section.tasks.length} ${section.tasks.length === 1 ? 'task' : 'tasks'}`}</span>
                        </h4>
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
