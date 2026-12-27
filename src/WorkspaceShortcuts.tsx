import { useEffect, useRef, useState } from 'react'
import type { ReactNode, RefObject } from 'react'
import { WorkspaceIcon } from './WorkspaceIcon'

export function useWorkspaceShortcuts() {
  const [showTaskFilters, setShowTaskFilters] = useState(false)
  const [showProjects, setShowProjects] = useState(true)
  const help = useRef<HTMLDialogElement>(null)
  const taskSearchRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    function handleWorkspaceShortcut(event: KeyboardEvent) {
      const target = event.target
      const appMain = document.getElementById('workspace-content')
      const appHeader = document.querySelector('.workspace-app-header')
      // oxlint-disable-next-line @nkzw/no-instanceof -- Same-document DOM event target must be narrowed before accessing DOM properties.
      if (target instanceof Node && target !== document.body &&
        target !== document.documentElement &&
        !appMain?.contains(target) && !appHeader?.contains(target)) {return}
      const slash = event.key === '/' && !event.ctrlKey && !event.metaKey
      const controlSearch = event.key.toLowerCase() === 'k' && (event.ctrlKey !== event.metaKey)
      // oxlint-disable-next-line @nkzw/no-instanceof -- Same-document event target must be a DOM element.
      const editable = target instanceof HTMLElement &&
        (target.matches('input, textarea, select') || target.isContentEditable)
      if (event.defaultPrevented || event.repeat || event.isComposing || event.altKey || (editable && !controlSearch) || document.querySelector('dialog[open]')) {return}
      if (appMain && getComputedStyle(appMain).display === 'none') {return}
      if (!event.ctrlKey && !event.metaKey) {
        if (event.key === '?') {
          event.preventDefault()
          help.current?.showModal()
          return
        }
        if (event.shiftKey && event.key.toLowerCase() === 'f') {
          event.preventDefault()
          setShowTaskFilters(current => !current)
          return
        }
        if (event.shiftKey && event.key.toLowerCase() === 'n') {
          const input = document.activeElement?.closest('.workspace-project')?.querySelector<HTMLInputElement>('.task-composer input')
            ?? appMain?.querySelector<HTMLInputElement>('.task-composer input')
            ?? appMain?.querySelector<HTMLInputElement>('#project-name')
          if (!input) {return}
          event.preventDefault()
          setShowProjects(true)
          requestAnimationFrame(() => input.focus())
          return
        }
      }
      if (!slash && !controlSearch) {return}
      event.preventDefault()
      taskSearchRef.current?.focus()
      taskSearchRef.current?.select()
    }
    document.addEventListener('keydown', handleWorkspaceShortcut)
    return () => document.removeEventListener('keydown', handleWorkspaceShortcut)
  }, [])
  return { help, taskSearchRef, showTaskFilters, setShowTaskFilters, showProjects, setShowProjects }
}

type DialogRef = RefObject<HTMLDialogElement | null>

export function WorkspaceDialog({ dialog, title, closeLabel, id, className, children }: {
  dialog: DialogRef
  title: string
  closeLabel: string
  id?: string
  className?: string
  children: ReactNode
}) {
  return (
    <dialog ref={dialog} id={id} className={className ? `workspace-setup ${className}` : 'workspace-setup'} aria-label={title}>
      <div className="settings-heading">
        <h2>{title}</h2>
        <button type="button" aria-label={closeLabel} onClick={() => dialog.current?.close()}>
          <WorkspaceIcon name="close" />
        </button>
      </div>
      {children}
    </dialog>
  )
}

export function ShortcutGuide({ dialog }: { dialog: DialogRef }) {
  return (
    <WorkspaceDialog dialog={dialog} title="Keyboard shortcuts" closeLabel="Close shortcuts" className="shortcut-guide">
      <dl>
        <dt>Search tasks</dt><dd><kbd>/</kbd> or <kbd>Ctrl / ⌘ K</kbd></dd>
        <dt>New task</dt><dd><kbd>Shift N</kbd></dd>
        <dt>Toggle filters</dt><dd><kbd>Shift F</kbd></dd>
        <dt>Save description</dt><dd><kbd>Ctrl / ⌘ Enter</kbd></dd>
        <dt>Clear search or cancel rename</dt><dd><kbd>Esc</kbd></dd>
        <dt>Show shortcuts</dt><dd><kbd>?</kbd></dd>
      </dl>
    </WorkspaceDialog>
  )
}
