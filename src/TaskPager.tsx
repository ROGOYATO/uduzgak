import { useState } from 'react'
import { taskPageSize } from './domain/task-view-projections'
import { WorkspaceIcon } from './WorkspaceIcon'

interface TaskPagerProps {
  label: string
  count: number
  page: number
  pageCount: number
  onChange: (page: number) => void
}

function PageEntry({ label, page, pageCount, onChange }: Omit<TaskPagerProps, 'count'>) {
  const [entry, setDraft] = useState<string>()
  const draft = entry ?? String(page)
  const next = Number(draft)
  const valid = /^\d+$/.test(draft) && next >= 1 && next <= pageCount
  function submit() {
    if (valid && next !== page) {
      setDraft(undefined)
      onChange(next)
    }
  }
  return (
    <span className="page-entry" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) {setDraft(undefined)}
    }}>
      <input aria-label={label} inputMode="numeric" enterKeyHint="go" value={draft}
        aria-invalid={!valid} title={`Enter a page from 1 to ${pageCount}`}
        onFocus={event => event.currentTarget.select()}
        onChange={event => setDraft(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter') {
            event.preventDefault()
            submit()
          } else if (event.key === 'Escape') {
            event.stopPropagation()
            setDraft(undefined)
          }
        }} />
      {valid && next !== page
        ? <button type="button" onMouseDown={event => event.preventDefault()} onClick={submit}>Go</button>
        : <span>/ {pageCount}</span>}
    </span>
  )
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
          {pageCount > 20 ? (
            <PageEntry label={label} page={page} pageCount={pageCount} onChange={onChange} />
          ) : (
            <select aria-label={label} value={page} onChange={event => onChange(Number(event.target.value))}>
              {Array.from({ length: pageCount }, (_, i) => (
                <option key={i} value={i + 1}>{i + 1} / {pageCount}</option>
              ))}
            </select>
          )}
          <button type="button" aria-label="Next page" disabled={page === pageCount} onClick={() => onChange(page + 1)}>
            <WorkspaceIcon name="chevron" />
          </button>
        </div>
      )}
    </div>
  )
}
