import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { WorkspaceIcon } from './WorkspaceIcon'

interface CollectionHeaderProps {
  title: string
  headingId: string
  icon: 'workspace-goals' | 'workspace-automations'
  count: number
  action: string
  hint: string
  onCreate: () => boolean
  starters: Array<{ title: string; description: string; prepare: () => void }>
  children: ReactNode
}

export function CollectionHeader({ title, headingId, icon, count, action, hint, onCreate, starters, children }: CollectionHeaderProps) {
  const [creating, setCreating] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)

  function close() {
    setCreating(false)
    trigger.current?.focus()
  }

  return (
    <>
      <header className="collection-heading">
        <h2 id={headingId}>{title}</h2>
        <span className="collection-count">{count}</span>
        <button type="button" ref={trigger} aria-expanded={creating}
          onClick={() => setCreating(!creating)}>
          <WorkspaceIcon name={creating ? 'close' : 'plus'} />{creating ? 'Cancel' : action}
        </button>
      </header>
      {creating ? (
        <form className="creation-form" aria-label={action}
          onKeyDown={event => {
            if (event.key === 'Escape') {event.preventDefault(); close()}
          }}
          onSubmit={event => {
            event.preventDefault()
            if (onCreate()) {close()}
          }}>
          {children}
        </form>
      ) : count === 0 && (
        <div className="collection-empty">
          <WorkspaceIcon name={icon} />
          <h3>No {title.toLowerCase()} yet</h3>
          <p>{hint}</p>
          <div className="collection-starters">
            {starters.map(starter => (
              <button key={starter.title} type="button" aria-label={starter.title}
                onClick={() => {starter.prepare(); setCreating(true)}}>
                <strong>{starter.title}</strong>
                <small>{starter.description}</small>
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  )
}
