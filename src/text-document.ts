import { ApiError, change, read } from './api'
import { messageOf } from './hooks'

export interface TextState {
  text?: string
  status: 'saved' | 'waiting' | 'saving' | 'conflict' | 'failed'
  error?: string
}

const saveAfter = 700

/** One open text file: what is on screen, and the last version the server confirmed. */
export function openTextDocument(path: string) {
  let state: TextState = { status: 'saved' }
  let saved = { content: '', revision: '' }
  let saving = false
  let unreachable = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const listeners = new Set<() => void>()

  function set(next: Partial<TextState>) {
    state = { ...state, ...next }
    for (const listener of listeners) {listener()}
  }
  const changed = () => state.text !== undefined && state.text !== saved.content

  function show(document: typeof saved) {
    saved = document
    set({ text: document.content, status: 'saved', error: undefined })
  }

  async function save(): Promise<void> {
    clearTimeout(timer)
    const content = state.text
    if (saving || content === undefined || !changed()) {return}
    saving = true
    set({ status: 'saving' })
    try {
      const { revision } = await change('text', path, { content, revision: saved.revision })
      saved = { content, revision }
      unreachable = false
      set({ status: 'saved', error: undefined })
    } catch (error) {
      unreachable = error instanceof ApiError && !error.status
      set({ status: error instanceof ApiError && error.status === 409 ? 'conflict' : 'failed', error: messageOf(error) })
      return
    } finally {saving = false}
    // Text typed while the request was on its way still needs saving.
    await save()
  }

  return {
    changed, save,
    state: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {listeners.delete(listener)}
    },
    /** Shows someone else's change, but never over unsaved text. */
    load: async () => {
      // The server may be back.
      if (unreachable && state.status === 'failed') {
        await save()
        return
      }
      const started = saved.revision
      if (saving || changed()) {return}
      try {
        const document = await read('text', path)
        if (!saving && !changed() && started === saved.revision && document.revision !== started) {show(document)}
        else if (state.status === 'saved' && state.error) {set({ error: undefined })}
      } catch (error) {set({ error: messageOf(error) })}
    },
    type: (text: string) => {
      set({ text, status: state.status === 'conflict' ? 'conflict' : 'waiting' })
      clearTimeout(timer)
      if (state.status !== 'conflict') {timer = setTimeout(() => {void save()}, saveAfter)}
    },
    resolve: async (keep: 'mine' | 'theirs') => {
      try {
        const document = await read('text', path)
        if (keep === 'theirs') {show(document)}
        else {
          saved = document
          set({ status: 'saved', error: undefined })
          await save()
        }
      } catch (error) {set({ error: messageOf(error) })}
    },
  }
}
