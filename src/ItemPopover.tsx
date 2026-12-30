import { useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { WorkspaceIcon } from './WorkspaceIcon'

export interface PopoverProps {
  anchor: HTMLButtonElement
  close: () => void
}

function place(panel: HTMLElement, anchor: HTMLElement) {
  const rect = anchor.getBoundingClientRect()
  const viewport = window.visualViewport
  const left = (viewport?.offsetLeft ?? 0) + 8
  const top = (viewport?.offsetTop ?? 0) + 8
  const right = left + (viewport?.width ?? window.innerWidth) - 16
  const bottom = top + (viewport?.height ?? window.innerHeight) - 16
  panel.style.maxWidth = right - left + 'px'
  const width = panel.offsetWidth
  const x = rect.left + rect.width / 2 < (left + right) / 2 ? rect.left : rect.right - width
  const below = bottom - rect.bottom - 4
  const above = rect.top - top - 4
  const flip = below < panel.scrollHeight + 2 && above > below
  const space = flip ? above : below
  panel.style.maxHeight = Math.min(bottom - top, Math.max(140, space)) + 'px'
  const y = flip ? rect.top - panel.offsetHeight - 4 : rect.bottom + 4
  panel.style.left = Math.max(left, Math.min(x, right - width)) + 'px'
  panel.style.top = Math.max(top, Math.min(y, bottom - panel.offsetHeight)) + 'px'
}

export function ItemPopover({ anchor, close, label, title, back, children }: PopoverProps & {
  label: string
  title: string
  back?: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const editing = Boolean(back)
  useLayoutEffect(() => {
    const panel = ref.current
    if (!panel) {return}
    anchor.setAttribute('aria-expanded', 'true')
    function dismiss(event: Event) {
      const path = event.composedPath()
      if (panel && !path.includes(panel) && !path.includes(anchor)) {close()}
    }
    const update = () => {
      if (!anchor.isConnected || anchor.getClientRects().length === 0) {close(); return}
      place(panel, anchor)
    }
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(update)
    observer?.observe(panel)
    window.addEventListener('resize', update)
    window.visualViewport?.addEventListener('resize', update)
    window.visualViewport?.addEventListener('scroll', update)
    document.addEventListener('scroll', update, true)
    document.addEventListener('pointerdown', dismiss, true)
    document.addEventListener('focusin', dismiss)
    window.addEventListener('hashchange', close)
    return () => {
      anchor.removeAttribute('aria-expanded')
      observer?.disconnect()
      window.removeEventListener('resize', update)
      window.visualViewport?.removeEventListener('resize', update)
      window.visualViewport?.removeEventListener('scroll', update)
      document.removeEventListener('scroll', update, true)
      document.removeEventListener('pointerdown', dismiss, true)
      document.removeEventListener('focusin', dismiss)
      window.removeEventListener('hashchange', close)
    }
  }, [anchor, close])

  useLayoutEffect(() => {
    const panel = ref.current
    if (!panel) {return}
    panel.scrollTop = 0
    place(panel, anchor)
    const first = panel.querySelector<HTMLElement>('form input, form select, form button, .item-choices button')
    first?.focus({ preventScroll: true })
    if (first?.tagName === 'INPUT' && first.getAttribute('type') !== 'file') {
      panel.querySelector('input')?.select()
    }
  }, [anchor, editing, title])

  function cancel() {
    close()
    anchor.focus({ preventScroll: true })
  }
  return <div ref={ref} className="item-popover" role="dialog" aria-label={label}
    onKeyDown={event => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        cancel()
        return
      }
      if (editing || event.currentTarget.querySelector('form') || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {return}
      const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('.item-choices button'))
      const index = buttons.findIndex(button => button.matches(':focus'))
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
        : (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
      event.preventDefault()
      buttons[next]?.focus()
    }}>
    <header>
      {back && <button type="button" aria-label="Back" onClick={back}><WorkspaceIcon name="chevron" /></button>}
      <strong title={title}>{title}</strong>
      <button type="button" aria-label="Close" onClick={cancel}><WorkspaceIcon name="close" /></button>
    </header>
    {children}
  </div>
}
