import { useLayoutEffect, useState, useSyncExternalStore } from 'react'

import { WorkspaceIcon } from './WorkspaceIcon'

export function section(fragment: string, hasDataSettings: boolean) {
  if (fragment.startsWith('workspace-team/')) {return 'workspace-team'}
  if (fragment.startsWith('workspace-pages/')) {return 'workspace-pages'}
  if (fragment === 'workspace-team' || fragment === 'workspace-files' || fragment === 'workspace-pages') {return fragment}
  if (hasDataSettings && fragment === 'workspace-data-sync') {return fragment}
  return 'workspace-content'
}

export function returnToTasks() {
  if (section(readFragment(), true) !== 'workspace-content') {window.location.hash = 'workspace-content'}
}

function subscribe(listener: () => void) {
  window.addEventListener('hashchange', listener)
  return () => window.removeEventListener('hashchange', listener)
}

function readFragment() {
  return window.location.hash.slice(1)
}

export function useFragment() {
  return useSyncExternalStore(subscribe, readFragment, () => '')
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

interface SidebarProps {
  create?: () => void
  children: React.ReactNode
  hasDataSettings?: boolean
  allProjects: boolean
  onAllProjects: () => void
  onSettings: () => void
}

export function WorkspaceSectionNavigation({ children, create, hasDataSettings = false, allProjects, onAllProjects, onSettings }: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false)
  const fragment = useFragment()
  const active = section(fragment, hasDataSettings)
  const tasks = active === 'workspace-content'
  const toggleLabel = collapsed ? 'Expand sidebar' : 'Collapse sidebar'
  useLayoutEffect(() => {
    if (fragment !== active && !fragment.startsWith(active + '/')) {return}
    const frame = requestAnimationFrame(() => document.getElementById(active)?.focus({ preventScroll: true }))
    document.documentElement.scrollTop = 0
    return () => cancelAnimationFrame(frame)
  }, [active, fragment])
  return (
    <>
      <a className="skip-link" href={`#${active}`}>Skip to workspace content</a>
      <div className="workspace-sidebar" data-section={active} data-collapsed={collapsed}>
        <header className="workspace-app-header">
          <a href="#workspace-content" title="Tasks" aria-label="Tasks">
            <svg aria-hidden="true" width="28" height="28" viewBox="0 0 32 32" fill="none">
              <rect width="32" height="32" rx="10" fill="#7047ed" />
              <path d="M8 9v8a8 8 0 0 0 16 0v-4" stroke="white" strokeWidth="4" strokeLinecap="round" />
              <circle cx="24" cy="7" r="2.4" fill="#75f5c7" />
            </svg>
            <h1>uduzgak</h1>
          </a>
          <button type="button" className="collapse-tree" aria-label={toggleLabel} title={toggleLabel}
            aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}><WorkspaceIcon name="panel" /></button>
        </header>
        <nav aria-label="Workspace sections" className="workspace-section-nav">
          <div className="project-directory">
            <div className="personal-header">
              <a title="Personal" aria-label="Personal" href="#workspace-pages" aria-current={fragment === 'workspace-pages' ? 'page' : undefined}>
                <WorkspaceIcon name="lock" /><span>Personal</span>
              </a>
              {create && <button type="button" title="New item" aria-label="New item" aria-haspopup="dialog" onClick={create}>
                <WorkspaceIcon name="plus" /></button>}
            </div>
            <button type="button" className="workspace-project-choice" title="All tasks" aria-label="All tasks"
              aria-pressed={tasks && allProjects} onClick={onAllProjects}>
              <WorkspaceIcon name="workspace-content" /><span>All tasks</span>
            </button>
            <a title="Files" aria-label="Files" href="#workspace-files" aria-current={active === 'workspace-files' ? 'page' : undefined}>
              <WorkspaceIcon name="clip" /><span>Files</span>
            </a>
            {children}
          </div>
          <div className="sidebar-tools">
            {hasDataSettings && <a title="Data & sync" aria-label="Data & sync" href="#workspace-data-sync"
              aria-current={active === 'workspace-data-sync' ? 'page' : undefined}>
              <WorkspaceIcon name="workspace-data-sync" /><span>Data &amp; sync</span>
            </a>}
            <button className="setup-trigger" type="button" onClick={onSettings} aria-haspopup="dialog" aria-label="Workspace settings" title="Workspace settings">
              <WorkspaceIcon name="settings" /><span>Settings</span>
            </button>
            <ThemeSwitch />
          </div>
        </nav>
      </div>
    </>
  )
}
