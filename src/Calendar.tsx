import { useState } from 'react'
import type { Task } from '../shared/task-list.mjs'
import { Icon } from './icons'
import { dragSource, dropTarget, QuickAdd, Tags } from './tasks'
import type { TaskViewProps } from './tasks'

// Weeks start on Monday. 1 January 2024 was one.
const weekdays = Array.from({ length: 7 }, (_, index) => new Date(2024, 0, index + 1))

function isoDate(date: Date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

/** Whole weeks around a month. */
function daysOf(month: Date) {
  const offset = (month.getDay() + 6) % 7
  const length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  return Array.from({ length: Math.ceil((offset + length) / 7) * 7 },
    (_, index) => new Date(month.getFullYear(), month.getMonth(), index + 1 - offset))
}

function today() {
  return isoDate(new Date())
}

function thisMonth() {
  const now = new Date()
  return monthAt(now.getFullYear(), now.getMonth())
}

function monthAt(year: number, month: number) {
  return new Date(year, month, 1)
}

/** Tasks by due date. Dragging one to another day changes the date. */
export function Calendar({ tasks, editable, edit, open }: TaskViewProps & { tasks: Array<Task> }) {
  const [month, setMonth] = useState(thisMonth)
  const undated = tasks.filter(task => !task.due && task.status !== 'done')
  const turn = (step: number) => setMonth(monthAt(month.getFullYear(), month.getMonth() + step))
  const entry = (task: Task) => <li key={task.id} {...dragSource(task, editable)}>
    <button type="button" className="entry" data-status={task.status} data-priority={task.priority} title={task.title} onClick={() => open(task)}>{task.title}</button>
  </li>

  return <div className="calendar">
    <div className="toolbar">
      <h2 aria-live="polite">{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
      <button type="button" className="quiet square previous" aria-label="Previous month" onClick={() => turn(-1)}><Icon name="chevron" /></button>
      <button type="button" className="quiet square" aria-label="Next month" onClick={() => turn(1)}><Icon name="chevron" /></button>
      <button type="button" onClick={() => setMonth(thisMonth())}>Today</button>
    </div>
    <div className="weekdays" aria-hidden="true">{weekdays.map(day => <span key={day.getDate()}>{day.toLocaleDateString(undefined, { weekday: 'short' })}</span>)}</div>
    <ol className="days">{daysOf(month).map(day => {
      const date = isoDate(day)
      const due = tasks.filter(task => task.due === date)
      const name = day.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })
      return <li key={date} aria-label={name} data-today={date === today()} data-outside={day.getMonth() !== month.getMonth()} data-empty={!due.length}
        {...(editable ? dropTarget(id => {void edit({ id, changes: { due: date } })}) : {})}>
        <div className="day">
          <time dateTime={date}>{day.getDate()}<span className="weekday"> {day.toLocaleDateString(undefined, { weekday: 'long' })}</span></time>
          {/* The field pushes the tasks below it down, so it goes away once it is used. */}
          {editable && <QuickAdd one label={'Add a task on ' + name} add={title => edit({ add: { title, status: 'todo', due: date } })} />}
        </div>
        <ul>{due.map(entry)}</ul>
      </li>
    })}</ol>
    {undated.length > 0 && <section className="undated" aria-label="No date" {...(editable ? dropTarget(id => {void edit({ id, changes: { due: null } })}) : {})}>
      <h2>No date <span className="count">{undated.length}</span></h2>
      <ul>{undated.map(task => <li key={task.id} {...dragSource(task, editable)}>
        <button type="button" className="card" onClick={() => open(task)}>{task.title}<Tags task={task} /></button>
      </li>)}</ul>
    </section>}
  </div>
}
