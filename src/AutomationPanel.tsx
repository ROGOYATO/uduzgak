import { CollectionHeader } from './CollectionHeader'
import { WorkspaceIcon } from './WorkspaceIcon'
import { useState } from 'react'

import type { FormEvent } from 'react'

import type { WorkspaceCommands } from './application/workspace-commands'
import type {
  Automation,
  AutomationAction,
  AutomationCondition,
  AutomationTrigger,
} from './domain/automation'
import type { WorkspaceState } from './domain/workspace'

const triggerKinds: Array<AutomationTrigger['kind']> = [
  'task.created',
  'task.statusChanged',
  'task.priorityChanged',
  'task.dueDateChanged',
  'task.archived',
  'task.restored',
]

const triggerLabels: Record<AutomationTrigger['kind'], string> = {
  'task.created': 'Task created',
  'task.statusChanged': 'Status changed',
  'task.priorityChanged': 'Priority changed',
  'task.dueDateChanged': 'Due date changed',
  'task.archived': 'Task archived',
  'task.restored': 'Task restored',
}

type ConditionKind = AutomationCondition['kind']
type ActionKind = AutomationAction['kind']

const conditionKinds: Array<ConditionKind> = [
  'project',
  'status',
  'priority',
  'dueDate.present',
  'tag',
]
const actionKinds: Array<ActionKind> = [
  'status.set',
  'priority.set',
  'project.move',
  'list.move',
  'task.archive',
]

function triggerFromKind(kind: AutomationTrigger['kind']): AutomationTrigger {
  return { kind }
}

type ValueOption = { value: string; label: string }

const statusOptions: Array<ValueOption> = [
  { value: 'todo', label: 'To do' },
  { value: 'doing', label: 'Doing' },
  { value: 'done', label: 'Done' },
]
const priorityOptions: Array<ValueOption> = [
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
]

function namedOptions(entries: ReadonlyArray<{id: string; name: string}>, emptyLabel: string): Array<ValueOption> {
  return entries.length > 0
    ? entries.map(entry => ({ value: entry.id, label: entry.name }))
    : [{ value: '', label: emptyLabel }]
}

function valueOptions(kind: ConditionKind | ActionKind, state: WorkspaceState): Array<ValueOption> {
  switch (kind) {
    case 'project':
    case 'project.move':
      return namedOptions(state.projects, 'No Projects')
    case 'status':
    case 'status.set':
      return statusOptions
    case 'priority':
    case 'priority.set':
      return priorityOptions
    case 'dueDate.present':
      return [{value: 'true', label: 'Present'}, {value: 'false', label: 'Absent'}]
    case 'tag':
      return namedOptions(state.tags ?? [], 'No Tags')
    case 'list.move':
      return namedOptions(state.lists ?? [], 'No Lists')
    case 'task.archive':
      return []
  }
}

function buildCondition(
  kind: ConditionKind,
  value: string,
): AutomationCondition | null {
  switch (kind) {
    case 'project':
      return value ? { kind, projectId: value } : null
    case 'status':
      return value === 'todo' || value === 'doing' || value === 'done'
        ? { kind, status: value }
        : null
    case 'priority':
      return value === 'low' || value === 'normal' || value === 'high'
        ? { kind, priority: value }
        : null
    case 'dueDate.present':
      return value === 'true' || value === 'false'
        ? { kind, present: value === 'true' }
        : null
    case 'tag':
      return value ? { kind, tagId: value } : null
  }
}

function buildAction(kind: ActionKind, value: string): AutomationAction | null {
  switch (kind) {
    case 'status.set':
      return value === 'todo' || value === 'doing' || value === 'done'
        ? { kind, status: value }
        : null
    case 'priority.set':
      return value === 'low' || value === 'normal' || value === 'high'
        ? { kind, priority: value }
        : null
    case 'project.move':
      return value ? { kind, projectId: value } : null
    case 'list.move':
      return value ? { kind, listId: value } : null
    case 'task.archive':
      return { kind }
  }
}

function projectName(state: WorkspaceState, projectId: string): string {
  return state.projects.find((project) => project.id === projectId)?.name ?? projectId
}

function listName(state: WorkspaceState, listId: string): string {
  return state.lists?.find((list) => list.id === listId)?.name ?? listId
}

function tagName(state: WorkspaceState, tagId: string): string {
  return state.tags?.find((tag) => tag.id === tagId)?.name ?? tagId
}

function conditionLabel(condition: AutomationCondition, state: WorkspaceState): string {
  switch (condition.kind) {
    case 'project':
      return `Project is ${projectName(state, condition.projectId)}`
    case 'status':
      return `Status is ${condition.status === 'todo' ? 'To do' : condition.status === 'doing' ? 'Doing' : 'Done'}`
    case 'priority':
      return `Priority is ${condition.priority[0]?.toUpperCase()}${condition.priority.slice(1)}`
    case 'dueDate.present':
      return condition.present ? 'Due date is present' : 'Due date is absent'
    case 'tag':
      return `Tag includes ${tagName(state, condition.tagId)}`
  }
}

function actionLabel(action: AutomationAction, state: WorkspaceState): string {
  switch (action.kind) {
    case 'status.set':
      return `Set status to ${action.status === 'todo' ? 'To do' : action.status === 'doing' ? 'Doing' : 'Done'}`
    case 'priority.set':
      return `Set priority to ${action.priority[0]?.toUpperCase()}${action.priority.slice(1)}`
    case 'project.move':
      return `Move to Project ${projectName(state, action.projectId)}`
    case 'list.move':
      return `Move to List ${listName(state, action.listId)}`
    case 'task.archive':
      return 'Archive Task'
  }
}

const ruleLabels: Record<ConditionKind | ActionKind, string> = {
  project: 'Project', status: 'Status', priority: 'Priority', 'dueDate.present': 'Due date', tag: 'Tag',
  'status.set': 'Set status', 'priority.set': 'Set priority', 'project.move': 'Move to project',
  'list.move': 'Move to list', 'task.archive': 'Archive task',
}

function ValueSelect({ id, label, options, value, onChange }: {
  id: string
  label: string
  options: Array<ValueOption>
  value: string
  onChange: (value: string) => void
}) {
  if (options.length === 0) {return null}
  return (
    <>
      <label className="sr" htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={event => onChange(event.target.value)}>
        {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </>
  )
}

function AutomationEditor({
  automation,
  state,
  onRename,
  onEnabledChange,
  onTriggerChange,
  onConditionsChange,
  onActionsChange,
  onDelete,
}: {
  automation: Automation
  state: WorkspaceState
  onRename: (name: string) => void
  onEnabledChange: (enabled: boolean) => void
  onTriggerChange: (trigger: AutomationTrigger) => void
  onConditionsChange: (conditions: Array<AutomationCondition>) => void
  onActionsChange: (actions: Array<AutomationAction>) => void
  onDelete: () => void
}) {
  const [nameDraft, setNameDraft] = useState(automation.name)
  const [conditionKind, setConditionKind] = useState<ConditionKind>('status')
  const [conditionValue, setConditionValue] = useState('todo')
  const [actionKind, setActionKind] = useState<ActionKind>('status.set')
  const [actionValue, setActionValue] = useState('todo')

  function submitRename(event: FormEvent) {
    event.preventDefault()
    if (nameDraft.trim()) {onRename(nameDraft)}
  }

  const [expanded, setExpanded] = useState(false)
  const ready = automation.actions.length > 0
  const conditionOptions = expanded ? valueOptions(conditionKind, state) : []
  const actionOptions = expanded ? valueOptions(actionKind, state) : []
  const pendingCondition = conditionOptions.some(option => option.value === conditionValue)
    ? buildCondition(conditionKind, conditionValue) : null
  const pendingAction = actionKind === 'task.archive' || actionOptions.some(option => option.value === actionValue)
    ? buildAction(actionKind, actionValue) : null

  return (
    <article>
      <header className="collection-item-heading">
        <WorkspaceIcon name="workspace-automations" />
        <h3>{automation.name}</h3>
        <span data-active={automation.enabled && ready}>
          {!automation.enabled ? 'Paused' : ready ? 'Active' : 'Needs action'}
        </span>
        <button type="button" aria-expanded={expanded} aria-label={`Toggle rule ${automation.name}`}
          onClick={() => setExpanded(!expanded)}>{expanded ? 'Collapse' : 'Edit'}</button>
      </header>
      {!expanded && (
        <p className="rule-overview">
          {triggerLabels[automation.trigger.kind]}
          {automation.conditions.length > 0 && ` · ${automation.conditions.map(item => conditionLabel(item, state)).join(', ')}`}
          {' → '}{ready ? automation.actions.map(item => actionLabel(item, state)).join(', ') : 'Add an action to finish this rule'}
        </p>
      )}
      {expanded && <div className="collection-editor">
      <form onSubmit={submitRename}>
        <label htmlFor={`automation-name-${automation.id}`}>
          Name <span className="sr">for {automation.name}</span>
        </label>
        <input
          id={`automation-name-${automation.id}`}
          value={nameDraft}
          onChange={(event) => setNameDraft(event.target.value)}
        />
        <button type="submit">Save name <span className="sr">for {automation.name}</span></button>
      </form>

      <label>
        <input
          type="checkbox"
          checked={automation.enabled}
          onChange={(event) => onEnabledChange(event.target.checked)}
        />
        Enabled <span className="sr">for {automation.name}</span>
      </label>

      <label htmlFor={`automation-trigger-${automation.id}`}>
        Trigger <span className="sr">for {automation.name}</span>
      </label>
      <select
        id={`automation-trigger-${automation.id}`}
        value={automation.trigger.kind}
        onChange={event => {
          const kind = triggerKinds.find(candidate => candidate === event.target.value)
          if (kind) {onTriggerChange(triggerFromKind(kind))}
        }}
      >
        {triggerKinds.map((kind) => (
          <option key={kind} value={kind}>
            {triggerLabels[kind]}
          </option>
        ))}
      </select>

      <h4>Conditions</h4>
      {automation.conditions.length === 0 ? <p>No conditions</p> : null}
      <ul>
        {automation.conditions.map((condition, index) => (
          <li key={`${automation.id}-condition-${index}`}>
            {conditionLabel(condition, state)}{' '}
            <button
              type="button"
              onClick={() =>
                onConditionsChange(
                  automation.conditions.filter((_, candidate) => candidate !== index),
                )
              }
            >
              Remove condition {index + 1} from {automation.name}
            </button>
          </li>
        ))}
      </ul>
      <div className="rule-fields">
        <label htmlFor={`automation-condition-kind-${automation.id}`}>
          Condition type <span className="sr">for {automation.name}</span>
        </label>
        <select
          id={`automation-condition-kind-${automation.id}`}
          value={conditionKind}
          onChange={(event) => {
            const nextKind = conditionKinds.find(candidate => candidate === event.target.value)
            if (!nextKind) {return}
            setConditionKind(nextKind)
            setConditionValue(nextKind === 'priority' ? 'normal' : valueOptions(nextKind, state)[0]?.value ?? '')
          }}
        >
          {conditionKinds.map((kind) => (
            <option key={kind} value={kind}>
              {ruleLabels[kind]}
            </option>
          ))}
        </select>
        <ValueSelect
          id={`automation-condition-value-${automation.id}`}
          label={`Condition value for ${automation.name}`}
          options={conditionOptions}
          value={conditionValue}
          onChange={setConditionValue}
        />
        <button
          type="button"
          disabled={!pendingCondition}
          onClick={() => {
            if (pendingCondition) {
              onConditionsChange([...automation.conditions, pendingCondition])
            }
          }}
        >
          Add condition <span className="sr">to {automation.name}</span>
        </button>
      </div>

      <h4>Actions</h4>
      {automation.actions.length === 0 ? <p>No actions</p> : null}
      <ul>
        {automation.actions.map((action, index) => (
          <li key={`${automation.id}-action-${index}`}>
            {actionLabel(action, state)}{' '}
            <button
              type="button"
              onClick={() =>
                onActionsChange(
                  automation.actions.filter((_, candidate) => candidate !== index),
                )
              }
            >
              Remove action {index + 1} from {automation.name}
            </button>
          </li>
        ))}
      </ul>
      <div className="rule-fields">
        <label htmlFor={`automation-action-kind-${automation.id}`}>
          Action type <span className="sr">for {automation.name}</span>
        </label>
        <select
          id={`automation-action-kind-${automation.id}`}
          value={actionKind}
          onChange={(event) => {
            const nextKind = actionKinds.find(candidate => candidate === event.target.value)
            if (!nextKind) {return}
            setActionKind(nextKind)
            setActionValue(nextKind === 'priority.set' ? 'normal' : valueOptions(nextKind, state)[0]?.value ?? '')
          }}
        >
          {actionKinds.map((kind) => (
            <option key={kind} value={kind}>
              {ruleLabels[kind]}
            </option>
          ))}
        </select>
        <ValueSelect
          id={`automation-action-value-${automation.id}`}
          label={`Action value for ${automation.name}`}
          options={actionOptions}
          value={actionValue}
          onChange={setActionValue}
        />
        <button
          type="button"
          disabled={!pendingAction}
          onClick={() => {
            if (pendingAction) {onActionsChange([...automation.actions, pendingAction])}
          }}
        >
          Add action <span className="sr">to {automation.name}</span>
        </button>
      </div>

      <button type="button" onClick={onDelete}>
        Delete automation {automation.name}
      </button>
      </div>}
    </article>
  )
}

export interface AutomationPanelProps {
  state: WorkspaceState
  onAddAutomation: (...args: Parameters<WorkspaceCommands['addAutomation']>) => boolean | ReturnType<WorkspaceCommands['addAutomation']>
  onRenameAutomation: WorkspaceCommands['renameAutomation']
  onSetAutomationEnabled: WorkspaceCommands['setAutomationEnabled']
  onChangeAutomationTrigger: WorkspaceCommands['changeAutomationTrigger']
  onChangeAutomationConditions: WorkspaceCommands['changeAutomationConditions']
  onChangeAutomationActions: WorkspaceCommands['changeAutomationActions']
  onDeleteAutomation: WorkspaceCommands['deleteAutomation']
}

export function AutomationPanel({
  state,
  onAddAutomation,
  onRenameAutomation,
  onSetAutomationEnabled,
  onChangeAutomationTrigger,
  onChangeAutomationConditions,
  onChangeAutomationActions,
  onDeleteAutomation,
}: AutomationPanelProps) {
  const [name, setName] = useState('')
  const [enabled, setEnabled] = useState(true)
  const [triggerKind, setTriggerKind] =
    useState<AutomationTrigger['kind']>('task.created')

  function submitNewAutomation() {
    if (!name.trim()) {return false}

    if (onAddAutomation(name, {
      enabled,
      trigger: triggerFromKind(triggerKind),
      conditions: [],
      actions: [],
    }) === false) {return false}
    setName('')
    return true
  }

  return (
    <section id="workspace-automations" tabIndex={-1} aria-labelledby="automation-heading">
      <CollectionHeader title="Automations" headingId="automation-heading" icon="workspace-automations"
        count={state.automations?.length ?? 0} action="New rule" onCreate={submitNewAutomation}
        hint="Choose a trigger, then add conditions and actions to your rule.">
        <label htmlFor="new-automation-name">New automation name</label>
        <input
          id="new-automation-name" autoFocus placeholder="e.g. Assign new tasks"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <label htmlFor="new-automation-trigger">New automation trigger</label>
        <select
          id="new-automation-trigger"
          value={triggerKind}
          onChange={event => {
            const kind = triggerKinds.find(candidate => candidate === event.target.value)
            if (kind) {setTriggerKind(kind)}
          }}
        >
          {triggerKinds.map((kind) => (
            <option key={kind} value={kind}>
              {triggerLabels[kind]}
            </option>
          ))}
        </select>
        <label>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => setEnabled(event.target.checked)}
          />
          New automation enabled
        </label>
        <button type="submit" disabled={!name.trim()}>
          Add automation
        </button>
      </CollectionHeader>
      {state.automations?.map((automation) => (
        <AutomationEditor
          key={automation.id}
          automation={automation}
          state={state}
          onRename={(nextName) => onRenameAutomation(automation.id, nextName)}
          onEnabledChange={(nextEnabled) =>
            onSetAutomationEnabled(automation.id, nextEnabled)
          }
          onTriggerChange={(trigger) =>
            onChangeAutomationTrigger(automation.id, trigger)
          }
          onConditionsChange={(conditions) =>
            onChangeAutomationConditions(automation.id, conditions)
          }
          onActionsChange={(actions) =>
            onChangeAutomationActions(automation.id, actions)
          }
          onDelete={() => onDeleteAutomation(automation.id)}
        />
      ))}
    </section>
  )
}
