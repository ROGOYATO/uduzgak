import { useLayoutEffect, useSyncExternalStore } from 'react'

import { WorkspaceIcon } from './WorkspaceIcon'

const sections = [
  ['workspace-content', 'Tasks'],
  ['workspace-dashboard', 'Dashboard'],
  ['workspace-goals', 'Goals'],
  ['workspace-automations', 'Automations'],
  ['workspace-data-sync', 'Data & sync'],
] as const

function subscribe(listener: () => void) {
  window.addEventListener('hashchange', listener)
  return () => window.removeEventListener('hashchange', listener)
}

function readFragment() {
  return window.location.hash.slice(1)
}

export function WorkspaceSectionNavigation({ hasDataSettings = false }: { hasDataSettings?: boolean } = {}) {
  const fragment = useSyncExternalStore(subscribe, readFragment, () => '')
  const links = sections.filter(([id]) => hasDataSettings || id !== 'workspace-data-sync')
  // Project management, filters and other in-page anchors belong to Tasks.
  const active = links.find(([id]) => id === fragment)?.[0] ?? 'workspace-content'
  useLayoutEffect(() => {
    if (fragment === active) {document.getElementById(active)?.focus()}
  }, [active, fragment])
  return (
    <>
      <a className="skip-link" href={`#${active}`}>Skip to workspace content</a>
      <nav data-section={active} aria-label="Workspace sections" className="workspace-section-nav">
        <div className="brand-mark" aria-hidden="true">
          <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
            <rect width="32" height="32" rx="10" fill="#7047ed" />
            <path d="M8 9v8a8 8 0 0 0 16 0v-4" stroke="white" strokeWidth="4" strokeLinecap="round" />
            <circle cx="24" cy="7" r="2.4" fill="#75f5c7" />
          </svg>
        </div>
        {links.map(([id, label]) => (
          <a key={id} title={label} aria-label={label} href={`#${id}`} aria-current={active === id ? 'page' : undefined}><WorkspaceIcon name={id} /><span>{label === 'Automations' ? 'Rules' : label === 'Data & sync' ? 'Sync' : label}</span></a>
        ))}
      </nav>
    </>
  )
}
