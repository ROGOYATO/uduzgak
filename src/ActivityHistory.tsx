import { useMemo, useRef, useState } from 'react'
import { describeTaskActivityEntry } from './domain/task-activity'
import type { TaskActivityEntry } from './domain/task-activity'
import { taskPageSize } from './domain/task-view-projections'
import { TaskPager } from './TaskPager'
import { WorkspaceIcon } from './WorkspaceIcon'
import './activity.css'

const categories = {
  'task.created': 'Created',
  'task.titleChanged': 'Renamed',
  'task.statusChanged': 'Status',
  'task.priorityChanged': 'Priority',
  'task.startDateChanged': 'Dates',
  'task.dueDateChanged': 'Dates',
  'task.projectChanged': 'Moved',
  'task.listChanged': 'Moved',
  'task.archived': 'Archived',
  'task.restored': 'Restored',
  'task.deleted': 'Deleted',
}
const types = [...new Set(Object.values(categories))]
const day = new Intl.DateTimeFormat('en', { dateStyle: 'medium' })
const time = new Intl.DateTimeFormat('en', { timeStyle: 'short' })

interface ActivityProps {
  entries: Array<TaskActivityEntry>
}

export function ActivityHistory({ entries }: ActivityProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="activity-toggle" aria-haspopup="dialog"
        aria-label={`Show activity history (${entries.length})`}
        onClick={() => {
          setOpen(true)
          dialog.current?.showModal()
        }}>
        <WorkspaceIcon name="history" /> Activity
      </button>
      <dialog ref={dialog} className="side-panel activity-panel" aria-labelledby="activity-title"
        closedby="any" onClose={() => setOpen(false)}>
        <header>
          <div><h2 id="activity-title">Activity history</h2><p>All projects</p></div>
          <button type="button" aria-label="Hide activity history" onClick={() => dialog.current?.close()}>
            <WorkspaceIcon name="close" />
          </button>
        </header>
        {open && <ActivityFeed entries={entries} />}
      </dialog>
    </>
  )
}

function ActivityFeed({ entries }: ActivityProps) {
  const feed = useRef<HTMLOListElement>(null)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [page, setPage] = useState(1)
  const matches = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term && !category) {return entries}
    return entries.filter(entry => (!category || categories[entry.event.kind] === category)
      && (!term || describeTaskActivityEntry(entry).toLowerCase().includes(term)))
  }, [entries, query, category])
  const pageCount = Math.max(1, Math.ceil(matches.length / taskPageSize))
  const current = Math.min(page, pageCount)
  const end = matches.length - (current - 1) * taskPageSize
  const rows = matches.slice(Math.max(0, end - taskPageSize), end).reverse()
  function resetResults() {
    setPage(1)
    if (feed.current) {feed.current.scrollTop = 0}
  }
  if (!entries.length) {
    return <div className="activity-empty"><WorkspaceIcon name="history" /><h3>No activity yet.</h3><p>Task changes will appear here.</p></div>
  }
  return (
    <>
      <div className="activity-tools">
        <label><WorkspaceIcon name="search" />
          <input type="search" aria-label="Search activity" placeholder="Search activity"
            value={query} onChange={event => {setQuery(event.target.value); resetResults()}} />
        </label>
        <select aria-label="Activity type" value={category} onChange={event => {setCategory(event.target.value); resetResults()}}>
          <option value="">All changes</option>
          {types.map(type => <option key={type}>{type}</option>)}
        </select>
      </div>
      {rows.length ? (
        <ol ref={feed} key={current} aria-label="Activity history entries" className="activity-feed">
          {rows.map((entry, index) => {
            const date = day.format(new Date(entry.occurredAt))
            const first = !index || date !== day.format(new Date(rows[index - 1].occurredAt))
            return (
              <li key={entry.sequence}>
                {first && <h3>{date}</h3>}
                <div data-kind={entry.event.kind}>
                  <time dateTime={entry.occurredAt} title={entry.occurredAt}>{time.format(new Date(entry.occurredAt))}</time>
                  <span>{describeTaskActivityEntry(entry)}</span>
                </div>
              </li>
            )
          })}
        </ol>
      ) : (
        <div className="activity-empty">
          <h3>No matching changes</h3>
          <button type="button" onClick={() => {setQuery(''); setCategory('')}}>Clear filters</button>
        </div>
      )}
      <TaskPager label="Activity page" count={matches.length} page={current} pageCount={pageCount} onChange={setPage} />
    </>
  )
}
