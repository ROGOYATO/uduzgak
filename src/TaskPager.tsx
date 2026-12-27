import { taskPageSize } from './domain/task-view-projections'
import { WorkspaceIcon } from './WorkspaceIcon'

interface TaskPagerProps {
  label: string
  count: number
  page: number
  pageCount: number
  onChange: (page: number) => void
}

export function TaskPager({ label, count, page, pageCount, onChange }: TaskPagerProps) {
  const first = (page - 1) * taskPageSize + 1
  const last = Math.min(page * taskPageSize, count)
  const range = first === last ? String(first) : `${first}–${last}`
  return (
    <div className="task-pager">
      <span role="status">{pageCount > 1 ? `${range} of ${count}` : `${count} ${count === 1 ? 'match' : 'matches'}`}</span>
      {pageCount > 1 && (
        <div role="group" aria-label={`${label} navigation`}>
          <button type="button" aria-label="Previous page" disabled={page === 1} onClick={() => onChange(page - 1)}>
            <WorkspaceIcon name="chevron" />
          </button>
          <select aria-label={label} value={page} onChange={event => onChange(Number(event.target.value))}>
            {Array.from({ length: pageCount }, (_, i) => (
              <option key={i} value={i + 1}>{i + 1} / {pageCount}</option>
            ))}
          </select>
          <button type="button" aria-label="Next page" disabled={page === pageCount} onClick={() => onChange(page + 1)}>
            <WorkspaceIcon name="chevron" />
          </button>
        </div>
      )}
    </div>
  )
}
