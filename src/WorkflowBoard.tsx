import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { CustomFieldDefinition } from './domain/custom-field'
import type { Task } from './domain/task'
import type { CustomFieldDefinitionCommands } from './CustomFieldDefinitions'
import type { TaskCustomFieldCommands } from './TaskCustomFieldEditing'
import { boardDragType, isNode } from './BoardStatusInteraction'
import { WorkspaceIcon } from './WorkspaceIcon'

interface WorkflowControlsProps extends CustomFieldDefinitionCommands {
  fields: Array<CustomFieldDefinition>
  field?: CustomFieldDefinition
  select: (id?: string) => void
}

export function WorkflowControls({ fields, field, select, onCreateCustomField, onAddCustomFieldOption }: WorkflowControlsProps) {
  const [mode, setMode] = useState<'workflow' | 'column' | null>(null)
  const [draft, setDraft] = useState('')
  const before = useRef<Set<string> | null>(null)
  useLayoutEffect(() => {
    const existing = before.current
    if (!existing) {return}
    before.current = null
    const created = fields.find(item => !existing.has(item.id) && item.type === 'select')
    if (created) {select(created.id)}
  }, [fields, select])

  function submit() {
    if (!draft.trim()) {return}
    if (mode === 'workflow' && onCreateCustomField) {
      before.current = new Set(fields.map(item => item.id))
      if (onCreateCustomField(draft.trim(), 'select') === false) {
        before.current = null
        return
      }
      setMode('column')
    } else if (field && onAddCustomFieldOption) {
      if (onAddCustomFieldOption(field.id, draft.trim()) === false) {return}
      setMode(null)
    }
    setDraft('')
  }

  return <div className="workflow-controls">
    <label>Columns
      <select value={field?.id ?? ''} onChange={event => {
        select(event.target.value || undefined)
        setMode(null)
        setDraft('')
      }}>
        <option value="">Status</option>
        {fields.filter(item => item.type === 'select').map(item =>
          <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>
    {mode ? <form onSubmit={event => {event.preventDefault(); submit()}}>
      <input key={mode} autoFocus placeholder={mode === 'workflow' ? 'Workflow name' : 'Column name'}
        aria-label={mode === 'workflow' ? 'Workflow name' : 'Column name'}
        value={draft} onChange={event => setDraft(event.target.value)} />
      <button type="submit" disabled={!draft.trim()}>{mode === 'workflow' ? 'Create workflow' : 'Add column'}</button>
      <button type="button" onClick={() => {setMode(null); setDraft('')}}>Cancel</button>
    </form> : <>
      {field && onAddCustomFieldOption ? <button type="button" onClick={() => setMode('column')}><WorkspaceIcon name="plus" />Column</button> : null}
      {onCreateCustomField ? <button type="button" onClick={() => setMode('workflow')}><WorkspaceIcon name="plus" />New workflow</button> : null}
    </>}
  </div>
}

interface WorkflowBoardProps extends TaskCustomFieldCommands {
  field: CustomFieldDefinition
  tasks: Array<Task>
  projectName: string
  renderTask: (task: Task) => ReactNode
  endDrag: () => void
  announce: (message: string) => void
}

export function WorkflowBoard({ field, tasks, projectName, renderTask, onChangeTaskCustomFieldValue, endDrag, announce }: WorkflowBoardProps) {
  const [target, setTarget] = useState<string | null>(null)
  const columns = [{ id: '', name: 'Unassigned' }, ...field.options ?? []]
  const groups = new Map(columns.map(column => [column.id, [] as Array<Task>]))
  for (const task of tasks) {
    const value = task.customFieldValues?.[field.id]
    const group = typeof value === 'string' ? groups.get(value) : undefined
    const bucket = group ?? groups.get('')
    bucket?.push(task)
  }
  return <ul className="task-board workflow-board" aria-label={`Board for ${projectName}`} onDragEnd={() => setTarget(null)}>
    {columns.map(column => {
      const cards = groups.get(column.id) ?? []
      return <li key={column.id} className={`task-board-column${target === column.id ? ' is-drop-target' : ''}`}
        aria-label={`Drop task into ${column.name}`}
        onDragOver={event => {
          if (!event.dataTransfer.types.includes(boardDragType)) {return}
          event.preventDefault()
          setTarget(column.id)
        }}
        onDragLeave={event => {
          if (!isNode(event.relatedTarget) || !event.currentTarget.contains(event.relatedTarget)) {setTarget(null)}
        }}
        onDrop={event => {
          event.preventDefault()
          setTarget(null)
          endDrag()
          const task = tasks.find(item => item.id === event.dataTransfer.getData(boardDragType))
          if (!task || !onChangeTaskCustomFieldValue || cards.includes(task)) {return}
          if (onChangeTaskCustomFieldValue(task.id, field.id, column.id || null) !== false) {
            announce(`Moved ${task.title} to ${column.name}`)
          }
        }}>
        <div className="task-board-heading"><h3>{column.name}</h3><span>{cards.length}</span></div>
        <ul className="task-board-stack" aria-label={`${column.name} tasks`}>{cards.map(renderTask)}</ul>
        {!cards.length ? <p className="drop-hint">Drop a task here</p> : null}
      </li>
    })}
  </ul>
}
