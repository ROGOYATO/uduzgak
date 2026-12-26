import { useState } from 'react'
import { evaluateCustomFieldFormula } from './domain/custom-field'
import type { CustomFieldDefinition, CustomFieldValue } from './domain/custom-field'
import type { Task } from './domain/task'

export interface TaskCustomFieldCommands {
  onChangeTaskCustomFieldValue?: (taskId: string, fieldId: string, value: CustomFieldValue | null) => void | boolean
}

/** Field-keyed drafts can be invalidated exactly when a field's type changes. */
export function useTaskCustomFieldEditing({ onChangeTaskCustomFieldValue }: TaskCustomFieldCommands) {
  const [drafts, setDrafts] = useState<Record<string, Record<string, string>>>({})

  function clearField(fieldId: string) {
    setDrafts(current => {
      const next = { ...current }
      delete next[fieldId]
      return next
    })
  }

  function value(task: Task, field: CustomFieldDefinition) {
    const current = task.customFieldValues?.[field.id]
    if (field.type === 'select') {return typeof current === 'string' ? current : ''}
    const saved = typeof current === 'string' || typeof current === 'number' ? current : ''
    return field.type === 'text' ? drafts[field.id]?.[task.id] ?? saved : saved
  }

  function commit(taskId: string, fieldId: string, next: CustomFieldValue | null) {
    return onChangeTaskCustomFieldValue?.(taskId, fieldId, next) !== false
  }

  function change(taskId: string, field: CustomFieldDefinition, raw: string) {
    if (field.type === 'text') {
      setDrafts(current => ({ ...current, [field.id]: { ...current[field.id], [taskId]: raw } }))
      return
    }
    commit(taskId, field.id, raw === '' ? null : field.type === 'number' ? Number(raw) : raw)
  }

  function finishText(taskId: string, fieldId: string, raw: string) {
    if (!commit(taskId, fieldId, raw === '' ? null : raw)) {return}
    setDrafts(current => {
      const fieldDrafts = { ...current[fieldId] }
      delete fieldDrafts[taskId]
      const next = { ...current }
      if (Object.keys(fieldDrafts).length === 0) {delete next[fieldId]}
      else {next[fieldId] = fieldDrafts}
      return next
    })
  }

  return { canEdit: !!onChangeTaskCustomFieldValue, value, change, commit, finishText, clearField }
}

type Editing = ReturnType<typeof useTaskCustomFieldEditing>

export function TaskCustomFieldEditor({ task, fields, editing }: {
  task: Task
  fields: ReadonlyArray<CustomFieldDefinition>
  editing: Editing
}) {
  if (!fields.length || (!editing.canEdit && !fields.some(field => field.type === 'formula'))) {return null}
  return (
    <fieldset>
      <legend>Custom fields<span className="sr"> for {task.title}</span></legend>
      {fields.map(field => {
        const label = <><span className="sr">Custom field </span>{field.name}<span className="sr"> for {task.title}</span></>
        const current = task.customFieldValues?.[field.id]
        if (field.type === 'formula') {
          const result = evaluateCustomFieldFormula(field.id, task, fields)
          return <label key={field.id}>{label}<output aria-label={`Custom field ${field.name} for ${task.title}`}>{result === null ? 'Unavailable' : String(result)}</output></label>
        }
        if (!editing.canEdit) {return null}
        if (field.type === 'select') {
          return (
            <label key={field.id}>{label}
              <select value={editing.value(task, field)} onChange={event => editing.change(task.id, field, event.target.value)}>
                <option value="">No selection</option>
                {(field.options ?? []).map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
              </select>
            </label>
          )
        }
        if (field.type === 'checkbox') {
          return (
            <label key={field.id}>
              <input type="checkbox" checked={current === true} onChange={event => editing.commit(task.id, field.id, event.target.checked)} />
              {label}
            </label>
          )
        }
        return (
          <label key={field.id}>{label}
            <input type={field.type} value={editing.value(task, field)}
              onChange={event => editing.change(task.id, field, event.target.value)}
              onBlur={event => {if (field.type === 'text') {editing.finishText(task.id, field.id, event.target.value)}}} />
          </label>
        )
      })}
    </fieldset>
  )
}
