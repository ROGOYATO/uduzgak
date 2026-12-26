import { useLayoutEffect, useState, useSyncExternalStore } from 'react'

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

const themeKey = 'workspace-app.theme'

function ThemeSwitch() {
  const [dark, setDark] = useState(() => {
    try {return localStorage.getItem(themeKey) === 'dark'} catch {return false}
  })
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    return () => {delete document.documentElement.dataset.theme}
  }, [dark])
  return <button className="theme-switch" type="button" aria-label="Dark mode" aria-pressed={dark}
    title={dark ? 'Use light theme' : 'Use dark theme'} onClick={() => {
      setDark(!dark)
      try {localStorage.setItem(themeKey, dark ? 'light' : 'dark')} catch { /* Session only. */ }
    }}>
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      {dark ? <><circle cx="12" cy="12" r="4" /><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2" /></>
        : <path d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z" />}
    </svg>
  </button>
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
        <ThemeSwitch />
      </nav>
    </>
  )
}
