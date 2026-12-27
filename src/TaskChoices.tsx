import { TaskPager } from './TaskPager'
import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { Task } from './domain/task'
import { taskPageSize } from './domain/task-view-projections'

interface TaskChoicesProps {
  tasks: ReadonlyArray<Task>
  searchLabel: string
  children: (options: ReadonlyArray<Task>) => ReactNode
}

export function TaskChoices({ tasks, searchLabel, children }: TaskChoicesProps) {
  const [query, setQuery] = useState('')
  const [requestedPage, setPage] = useState(1)
  const searchable = tasks.length > taskPageSize
  const term = searchable ? query.trim().toLowerCase() : ''
  const matches = useMemo(() => term ? tasks.filter(task => task.title.toLowerCase().includes(term)) : tasks,
    [tasks, term])
  const pages = Math.max(1, Math.ceil(matches.length / taskPageSize))
  const page = Math.min(requestedPage, pages)
  const options = matches.slice((page - 1) * taskPageSize, page * taskPageSize)
  return (
    <>
      {searchable && (
        <input type="search" placeholder="Search tasks…" aria-label={searchLabel}
          value={query} onChange={event => {setQuery(event.target.value); setPage(1)}}
          onKeyDown={event => {if (event.key === 'Enter') {event.preventDefault()}}} />
      )}
      {searchable && (
        <TaskPager label={`${searchLabel} page`} count={matches.length} page={page} pageCount={pages} onChange={setPage} />
      )}
      {children(options)}
    </>
  )
}
