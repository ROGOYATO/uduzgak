import { useId, useRef, useState } from 'react'

interface ReorderCandidate {
  id: string
  label: string
}

interface RelativeReorderProps {
  compact?: boolean
  label: string
  getCandidates: () => Array<ReorderCandidate>
  onMoveBefore?: (candidate: ReorderCandidate) => boolean | void
  onMoveAfter?: (candidate: ReorderCandidate) => boolean | void
}

/** Render destinations only on request, not every possible pair in the workspace. */
export function RelativeReorder({ compact, label, getCandidates, onMoveBefore, onMoveAfter }: RelativeReorderProps) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const candidates = open ? getCandidates() : []

  function move(action: (candidate: ReorderCandidate) => boolean | void, candidate: ReorderCandidate) {
    if (action(candidate) === false) {return}
    setOpen(false)
    trigger.current?.focus()
  }

  return (
    <div className="relative-reorder">
      <button ref={trigger} aria-label={`Reorder ${label}`} type="button" aria-controls={id} aria-expanded={open}
        onClick={() => setOpen(value => !value)}>
        {compact ? 'Move' : `Reorder ${label}`}
      </button>
      <div id={id} hidden={!open} className="relative-reorder-destinations">
        {open && candidates.length === 0 ? <p>No other items in this group.</p> : null}
        {candidates.map(candidate => (
          <div key={candidate.id}>
            {compact && <span>{candidate.label}</span>}
            {onMoveBefore ? <button type="button" aria-label={`Move ${label} before ${candidate.label}`} onClick={() => move(onMoveBefore, candidate)}>
              {compact ? 'Before' : `Move ${label} before ${candidate.label}`}
            </button> : null}
            {onMoveAfter ? <button type="button" aria-label={`Move ${label} after ${candidate.label}`} onClick={() => move(onMoveAfter, candidate)}>
              {compact ? 'After' : `Move ${label} after ${candidate.label}`}
            </button> : null}
          </div>
        ))}
      </div>
    </div>
  )
}
