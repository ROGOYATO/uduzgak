import { WorkspaceIcon } from './WorkspaceIcon'

interface CollectionItemHeadingProps {
  kind: 'goal' | 'rule'
  name: string
  badge: string
  active?: boolean
  expanded: boolean
  onToggle: () => void
}

export function CollectionItemHeading({ kind, name, badge, active, expanded, onToggle }: CollectionItemHeadingProps) {
  return (
    <header className="collection-item-heading">
      <WorkspaceIcon name={kind === 'goal' ? 'workspace-goals' : 'workspace-automations'} />
      <h3>{name}</h3>
      <span data-active={active}>{badge}</span>
      <button type="button" aria-expanded={expanded} aria-label={`Toggle ${kind} ${name}`} onClick={onToggle}>
        {expanded ? 'Collapse' : 'Edit'}
      </button>
    </header>
  )
}
