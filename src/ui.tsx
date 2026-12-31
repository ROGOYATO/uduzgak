import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'
import { splitName } from '../shared/file-kinds.mjs'
import { Icon } from './icons'

/** A file name with a quieter extension. */
export function Name({ children }: { children: string }) {
  const { stem, extension } = splitName(children)
  return <span className="name">{stem}{extension && <span className="extension">{extension}</span>}</span>
}

/** A button with a short list of actions. Choosing one, clicking elsewhere or Escape closes it. */
export function Menu({ label, children, trigger, className = 'quiet square', rightClick = false }: {
  label: string
  children: ReactNode
  trigger?: ReactNode
  className?: string
  /** Also opens at the pointer, for a right click anywhere in the surrounding [data-item]. */
  rightClick?: boolean
}) {
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const point = useRef<DOMRect>(undefined)

  useEffect(() => {
    const item = rightClick ? button.current?.closest<HTMLElement>('[data-item]') : undefined
    if (!item) {return}
    const controller = new AbortController()
    item.addEventListener('contextmenu', event => {
      // A long press keeps the menu of the browser, and so does a field.
      if (event.pointerType === 'touch' || item.querySelector('input')) {return}
      event.preventDefault()
      const show = () => {
        list.current?.hidePopover()
        point.current = new DOMRect(event.clientX, event.clientY)
        list.current?.showPopover()
      }
      // Some systems send this on press. The release would then count as a click outside and close the menu.
      if (event.buttons) {window.addEventListener('pointerup', () => setTimeout(show), { once: true, signal: controller.signal })}
      else {show()}
    }, { signal: controller.signal })
    return () => controller.abort()
  }, [rightClick])

  function place() {
    if (!button.current || !list.current) {return}
    const anchor = point.current ?? button.current.getBoundingClientRect()
    const { width, height } = list.current.getBoundingClientRect()
    const below = anchor.bottom + 4
    // It starts at the button, or ends there when the window has no room to the right.
    const left = anchor.left + width > innerWidth - 8 ? anchor.right - width : anchor.left
    list.current.style.left = Math.max(8, left) + 'px'
    list.current.style.top = Math.max(8, below + height > innerHeight - 8 ? anchor.top - height - 4 : below) + 'px'
  }

  return <>
    <button type="button" ref={button} className={className} popoverTarget={id} aria-label={trigger ? undefined : label} title={trigger ? undefined : label}>
      {trigger ?? <Icon name="more" />}
    </button>
    <div id={id} ref={list} popover="auto" className="menu" role="group" aria-label={label}
      onBeforeToggle={event => {
        if (event.newState !== 'open') {
          point.current = undefined
          return
        }
        // The next frame is the first one that can measure it, and nothing has been painted yet.
        requestAnimationFrame(() => {
          place()
          list.current?.querySelector('button')?.focus()
        })
      }}
      onKeyDown={event => {
        // The browser closes the menu. What is around it stays open.
        if (event.key === 'Escape') {event.stopPropagation()}
        const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
        if (!step || !list.current) {return}
        event.preventDefault()
        const buttons = [...list.current.querySelectorAll('button')]
        const at = buttons.findIndex(item => item.matches(':focus'))
        buttons.at((at + step) % buttons.length)?.focus()
      }}
      onClick={() => list.current?.hidePopover()}>
      {children}
    </div>
  </>
}

export function Dialog({ title, close, children, side = false }: { title: ReactNode; close: () => void; children: ReactNode; side?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    // A panel shows something first. A small dialog asks for something, so start there.
    if (!side) {element?.querySelector('input')?.focus()}
    return () => element?.close()
  }, [side])
  return <dialog ref={dialog} aria-labelledby={id} className={side ? 'side' : undefined}
    onClose={event => {
      // In development React mounts twice, so the event of the first close arrives when the dialog is open again.
      if (event.target === dialog.current && !dialog.current.open) {close()}
    }}
    onClick={event => {if (event.target === dialog.current) {dialog.current.close()}}}>
    <div className="dialog-body">
      <header>
        <h2 id={id}>{title}</h2>
        <button type="button" className="quiet square" aria-label="Close" onClick={() => dialog.current?.close()}><Icon name="close" /></button>
      </header>
      {children}
    </div>
  </dialog>
}

export function Notice({ children, alert = false }: { children: ReactNode; alert?: boolean }) {
  return <p className="notice" data-alert={alert} role={alert ? 'alert' : 'status'}>{children}</p>
}
