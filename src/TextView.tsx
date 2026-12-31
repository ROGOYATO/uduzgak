import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Node } from './api'
import { usePolling } from './hooks'
import { Markdown } from './markdown'
import { openTextDocument } from './text-document'
import { Notice } from './ui'

const stateNames = { saved: 'Saved', waiting: 'Saving…', saving: 'Saving…', conflict: 'Not saved', failed: 'Not saved' }

export function TextView({ node }: { node: Node }) {
  const [document] = useState(() => openTextDocument(node.path))
  const { text, status, error } = useSyncExternalStore(document.subscribe, document.state)
  usePolling(document.load, 4)
  useEffect(() => {
    function leave(event: BeforeUnloadEvent) {
      if (!document.changed()) {return}
      void document.save()
      event.preventDefault()
    }
    window.addEventListener('beforeunload', leave)
    return () => {
      window.removeEventListener('beforeunload', leave)
      void document.save()
    }
  }, [document])
  const editable = node.access === 'edit'
  const formatted = node.kind === 'doc'
  const [reading, setReading] = useState<boolean>()
  if (text === undefined) {return error ? <Notice alert>{error}</Notice> : null}
  const showReader = !editable || (reading ?? (formatted && text !== ''))
  return <div className="text">
    {editable && <div className="toolbar">
      {formatted && <fieldset className="switch">
        <legend className="hidden">Mode</legend>
        <label><input type="radio" name="mode" checked={showReader} onChange={() => setReading(true)} />Read</label>
        <label><input type="radio" name="mode" checked={!showReader} onChange={() => setReading(false)} />Edit</label>
      </fieldset>}
      <span className="save-state" role="status">{stateNames[status]}</span>
    </div>}
    {status === 'conflict' && <div className="notice" data-alert="true" role="alert">
      <span>Someone else changed this file while you were typing.</span>
      <button type="button" onClick={() => {void document.resolve('mine')}}>Keep my text</button>
      <button type="button" onClick={() => {void document.resolve('theirs')}}>Use their text</button>
    </div>}
    {error && status !== 'conflict' && <div className="notice" data-alert="true" role="alert">
      <span>{error}</span>{status === 'failed' && <button type="button" onClick={() => {void document.save()}}>Save again</button>}
    </div>}
    {showReader ? <article>{formatted ? <Markdown text={text} /> : <pre className="plain">{text}</pre>}
      {!text.trim() && <p className="empty">This file is empty.</p>}</article>
      : <textarea aria-label={node.name} value={text} placeholder={formatted ? '# Heading\n\nWrite in Markdown.' : 'Write something.'} spellCheck
        onChange={event => document.type(event.target.value)} />}
  </div>
}
