import { useState } from 'react'
import { errorMessage } from './workspace-ui-error'

export type MetadataCommand = () => void | boolean
export type MetadataError = (message: string | null) => void

/** Failed commands keep the draft; successful commands return to the saved value. */
export function commitMetadata(command: MetadataCommand, setError: MetadataError): boolean {
  try {
    if (command() === false) {return false}
    setError(null)
    return true
  } catch (error) {
    setError(errorMessage(error))
    return false
  }
}

export function MetadataNameEditor({ id, label, button, value = '', submit, setError }: {
  id: string
  label: string
  button: string
  value?: string
  submit: (name: string) => void | boolean
  setError: MetadataError
}) {
  const [draft, setDraft] = useState<string>()
  return (
    <form onSubmit={event => {
      event.preventDefault()
      if (!commitMetadata(() => submit(draft ?? value), setError)) {return}
      setDraft(undefined)
      const editor = event.currentTarget.closest<HTMLDetailsElement>('details.metadata-rename')
      if (editor) {
        editor.open = false
        editor.querySelector('summary')?.focus()
      }
    }}>
      <label htmlFor={id}>{label}</label>
      <input id={id} value={draft ?? value} onChange={event => setDraft(event.target.value)} />
      <button type="submit" aria-label={button}>{value ? 'Save' : button}</button>
    </form>
  )
}
