import { useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import type { Ref } from 'react'

export interface TaskMenuHandle {
  openAt: (x: number, y: number) => void
}

export function useTaskMenu(menuRef?: Ref<TaskMenuHandle>, align: 'start' | 'end' = 'end') {
  const [anchor, setAnchor] = useState<{ x: number, y: number, align?: 'start' | 'end' } | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)

  useImperativeHandle(menuRef, () => ({
    openAt(x, y) {
      const rect = trigger.current?.getBoundingClientRect()
      setAnchor(!x && !y && rect ? { x: rect.left, y: rect.bottom } : { x, y })
    },
  }), [])

  useLayoutEffect(() => {
    const box = panel.current
    const button = trigger.current
    if (!anchor || !box || !button) {return}
    const { width, height } = box.getBoundingClientRect()
    const left = anchor.align === 'end' ? anchor.x - width : anchor.x
    box.style.left = Math.max(8, Math.min(left, window.innerWidth - width - 8)) + 'px'
    box.style.top = Math.max(8, Math.min(anchor.y, window.innerHeight - height - 8)) + 'px'
    if (!anchor.align) {box.querySelector('button')?.focus({ preventScroll: true })}

    // A queued scroll event can arrive after the browser reveals the trigger.
    const initial = button.getBoundingClientRect()
    const onScroll = () => {
      const current = button.getBoundingClientRect()
      if (current.top !== initial.top || current.left !== initial.left) {setAnchor(null)}
    }
    const dismiss = (event: Event) => {
      const path = event.composedPath()
      if (!path.includes(button) && !path.includes(box)) {setAnchor(null)}
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) {return}
      event.preventDefault()
      event.stopPropagation()
      setAnchor(null)
      button.focus()
    }
    document.addEventListener('keydown', escape, true)
    document.addEventListener('pointerdown', dismiss, true)
    document.addEventListener('focusin', dismiss)
    document.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', dismiss)
    return () => {
      document.removeEventListener('keydown', escape, true)
      document.removeEventListener('pointerdown', dismiss, true)
      document.removeEventListener('focusin', dismiss)
      document.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', dismiss)
    }
  }, [anchor])

  function toggle() {
    const rect = trigger.current?.getBoundingClientRect()
    if (rect) {setAnchor(anchor ? null : { x: align === 'start' ? rect.left : rect.right, y: rect.bottom + 4, align })}
  }

  function close(restoreFocus = false) {
    setAnchor(null)
    if (restoreFocus) {trigger.current?.focus()}
  }

  return { open: anchor !== null, trigger, panel, toggle, close }
}
