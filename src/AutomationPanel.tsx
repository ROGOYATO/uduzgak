import { CollectionHeader } from './CollectionHeader'
import { CollectionItemHeading } from './CollectionItemHeading'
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

function TriggerSelect({ id, value, onChange }: {
  id: string
  value: AutomationTrigger['kind']
  onChange: (kind: AutomationTrigger['kind']) => void
}) {
  return (
    <select id={id} value={value} onChange={event => {
      const kind = triggerKinds.find(candidate => candidate === event.target.value)
      if (kind) {onChange(kind)}
    }}>
      {triggerKinds.map(kind => <option key={kind} value={kind}>{triggerLabels[kind]}</option>)}
    </select>
  )
}

type RuleDraft<K> = { kind: K; value: string }

function RuleFields<K extends ConditionKind | ActionKind, T>({ type, automation, state, kinds, draft, setDraft,
  items, describe, build, onChange }: {
  type: 'condition' | 'action'
  automation: Automation
  state: WorkspaceState
  kinds: Array<K>
  draft: RuleDraft<K>
  setDraft: (draft: RuleDraft<K>) => void
  items: Array<T>
  describe: (item: T, state: WorkspaceState) => string
  build: (kind: K, value: string) => T | null
  onChange: (items: Array<T>) => void
}) {
  const title = type === 'condition' ? 'Condition' : 'Action'
  const kindId = `automation-${type}-kind-${automation.id}`
  const options = valueOptions(draft.kind, state)
  const missing = options.length > 0 && !options.some(option => option.value === draft.value)
  const pending = missing ? null : build(draft.kind, draft.value)

  function changeKind(value: string) {
    const kind = kinds.find(candidate => candidate === value)
    if (!kind) {return}
    const priority = kind === 'priority' || kind === 'priority.set'
    setDraft({ kind, value: priority ? 'normal' : valueOptions(kind, state)[0]?.value ?? '' })
  }

  return (
    <>
      <h4>{title}s</h4>
      {items.length === 0 ? <p>No {type}s</p> : (
        <ul className="rule-entries">
          {items.map((item, index) => (
            <li key={index}>
              <span>{describe(item, state)}</span>
              <button type="button" aria-label={`Remove ${type} ${index + 1} from ${automation.name}`}
                onClick={() => onChange(items.filter((_, candidate) => candidate !== index))}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="rule-fields">
        <label htmlFor={kindId}>{title} type <span className="sr">for {automation.name}</span></label>
        <select id={kindId} value={draft.kind} onChange={event => changeKind(event.target.value)}>
          {kinds.map(kind => <option key={kind} value={kind}>{ruleLabels[kind]}</option>)}
        </select>
        {options.length > 0 && (
          <select id={`automation-${type}-value-${automation.id}`} aria-label={`${title} value for ${automation.name}`}
            value={missing ? '' : draft.value} onChange={event => setDraft({ ...draft, value: event.target.value })}>
            {missing && !options.some(option => !option.value) && <option value="" disabled>Choose a value</option>}
            {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        )}
        <button type="button" disabled={!pending} onClick={() => {
          if (pending) {onChange([...items, pending])}
        }}>
          Add {type} <span className="sr">to {automation.name}</span>
        </button>
      </div>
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
  const [condition, setCondition] = useState<RuleDraft<ConditionKind>>({ kind: 'status', value: 'todo' })
  const [action, setAction] = useState<RuleDraft<ActionKind>>({ kind: 'status.set', value: 'todo' })

  function submitRename(event: FormEvent) {
    event.preventDefault()
    if (nameDraft.trim()) {onRename(nameDraft)}
  }

  const [expanded, setExpanded] = useState(false)
  const ready = automation.actions.length > 0

  return (
    <article>
      <CollectionItemHeading kind="rule" name={automation.name} active={automation.enabled && ready}
        badge={!automation.enabled ? 'Paused' : ready ? 'Active' : 'Needs action'}
        expanded={expanded} onToggle={() => setExpanded(!expanded)} />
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

        <div className="rule-trigger">
          <label>
            <input type="checkbox" checked={automation.enabled}
              onChange={event => onEnabledChange(event.target.checked)} />
            Enabled <span className="sr">for {automation.name}</span>
          </label>
          <label htmlFor={`automation-trigger-${automation.id}`}>
            Trigger <span className="sr">for {automation.name}</span>
          </label>
          <TriggerSelect id={`automation-trigger-${automation.id}`} value={automation.trigger.kind}
            onChange={kind => onTriggerChange(triggerFromKind(kind))} />
        </div>
        <RuleFields type="condition" automation={automation} state={state} kinds={conditionKinds}
          draft={condition} setDraft={setCondition} items={automation.conditions}
          describe={conditionLabel} build={buildCondition} onChange={onConditionsChange} />
        <RuleFields type="action" automation={automation} state={state} kinds={actionKinds}
          draft={action} setDraft={setAction} items={automation.actions}
          describe={actionLabel} build={buildAction} onChange={onActionsChange} />

        <button type="button" onClick={onDelete}>
          Delete automation <span className="sr">{automation.name}</span>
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
  const [prioritize, setPrioritize] = useState(false)
  const [triggerKind, setTriggerKind] =
    useState<AutomationTrigger['kind']>('task.created')

  function submitNewAutomation() {
    if (!name.trim()) {return false}

    if (onAddAutomation(name, {
      enabled,
      trigger: triggerFromKind(triggerKind),
      conditions: [],
      actions: prioritize ? [{ kind: 'priority.set', priority: 'high' }] : [],
    }) === false) {return false}
    setName('')
    setPrioritize(false)
    return true
  }

  return (
    <section id="workspace-automations" tabIndex={-1} aria-labelledby="automation-heading">
      <CollectionHeader title="Automations" headingId="automation-heading" icon="workspace-automations"
        count={state.automations?.length ?? 0} action="New rule" onCreate={submitNewAutomation}
        hint="Start with an example or build a rule from scratch."
        starters={[{
          title: 'Prioritize new tasks',
          description: 'Set new tasks to high priority. Review the rule before enabling it.',
          prepare: () => {
            setName('Prioritize new tasks')
            setTriggerKind('task.created')
            setPrioritize(true)
            setEnabled(false)
          },
        }]}>
        <label htmlFor="new-automation-name">New automation name</label>
        <input
          id="new-automation-name" autoFocus placeholder="e.g. Assign new tasks"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <label htmlFor="new-automation-trigger">New automation trigger</label>
        <TriggerSelect id="new-automation-trigger" value={triggerKind} onChange={setTriggerKind} />
        <label htmlFor="initial-rule-action">First action</label>
        <select id="initial-rule-action" value={prioritize ? 'high' : 'none'}
          onChange={event => setPrioritize(event.target.value === 'high')}>
          <option value="none">Choose later</option>
          <option value="high">Set high priority</option>
        </select>
        <label className="rule-switch">
          <input
            aria-label="New automation enabled" type="checkbox"
            checked={enabled}
            onChange={(event) => setEnabled(event.target.checked)}
          />
          Enabled
        </label>
        <button type="submit" disabled={!name.trim()}>
          Add automation
        </button>
        <p className="creation-help">{prioritize
          ? `${triggerLabels[triggerKind]} → Set high priority. ${enabled ? 'Applies to all projects.' : 'This rule will start paused.'}`
          : 'Add an action after saving. A rule without actions does nothing.'}</p>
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
