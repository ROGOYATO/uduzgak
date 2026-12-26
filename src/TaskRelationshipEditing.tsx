import { useState } from 'react'
import type { Task } from './domain/task'
import { isTaskRelationshipType } from './domain/task-relationship'
import type { TaskRelationship, TaskRelationshipType } from './domain/task-relationship'
import { summarizeTaskRelationships } from './domain/task-relationship-summary'
import { errorMessage } from './workspace-ui-error'

export interface TaskRelationshipCommands {
  onCreateTaskRelationship?: (type: TaskRelationshipType, sourceTaskId: string, targetTaskId: string) => void | boolean
  onDeleteTaskRelationship?: (relationshipId: string) => void | boolean
}

interface RelationshipDraft {
  type: TaskRelationshipType
  targetId: string
}

const defaultDraft: RelationshipDraft = { type: 'blocks', targetId: '' }

function relationshipLabel(relationship: TaskRelationship, taskId: string, tasks: ReadonlyMap<string, Task>) {
  const outgoing = relationship.sourceTaskId === taskId
  const other = tasks.get(outgoing ? relationship.targetTaskId : relationship.sourceTaskId)?.title ?? 'Unknown task'
  switch (relationship.type) {
    case 'related': return `Related to ${other}`
    case 'blocks': return outgoing ? `Blocks ${other}` : `Blocked by ${other}`
    case 'duplicates': return outgoing ? `Duplicates ${other}` : `Duplicated by ${other}`
    case 'references': return outgoing ? `References ${other}` : `Referenced by ${other}`
  }
}

export function useTaskRelationshipEditing(
  tasks: ReadonlyArray<Task>, activeTasks: ReadonlyArray<Task>,
  relationships: ReadonlyArray<TaskRelationship>, commands: TaskRelationshipCommands,
  reportError: (message: string | null) => void,
) {
  const [drafts, setDrafts] = useState(new Map<string, RelationshipDraft>())
  const tasksById = new Map(tasks.map(task => [task.id, task]))
  const activeIds = new Set(activeTasks.map(task => task.id))
  const byTask = new Map<string, Array<TaskRelationship>>()
  for (const relationship of relationships) {
    for (const id of new Set([relationship.sourceTaskId, relationship.targetTaskId])) {
      const entries = byTask.get(id)
      if (entries) {entries.push(relationship)} else {byTask.set(id, [relationship])}
    }
  }

  function changeDraft(id: string, patch: Partial<RelationshipDraft>) {
    setDrafts(current => new Map(current).set(id, { ...(current.get(id) ?? defaultDraft), ...patch }))
  }

  function draftFor(id: string): RelationshipDraft {
    const draft = drafts.get(id) ?? defaultDraft
    return activeIds.has(draft.targetId) && draft.targetId !== id ? draft : { ...draft, targetId: '' }
  }

  function run(command: () => boolean | void, after?: () => void) {
    try {
      if (command() === false) {return}
      after?.()
      reportError(null)
    } catch (error) {
      reportError(errorMessage(error))
    }
  }

  return {
    canCreate: commands.onCreateTaskRelationship !== undefined && activeTasks.length > 1,
    canDelete: commands.onDeleteTaskRelationship !== undefined,
    activeTasks,
    draftFor,
    relationshipsFor: (id: string) => byTask.get(id) ?? [],
    label: (relationship: TaskRelationship, id: string) => relationshipLabel(relationship, id, tasksById),
    changeType: (id: string, type: string) => {
      if (isTaskRelationshipType(type)) {changeDraft(id, { type })}
    },
    changeTarget: (id: string, targetId: string) => changeDraft(id, { targetId }),
    create: (id: string) => {
      const { type, targetId } = draftFor(id)
      if (!targetId) {reportError('Select a relationship target task'); return}
      run(() => commands.onCreateTaskRelationship?.(type, id, targetId), () => changeDraft(id, { targetId: '' }))
    },
    remove: (id: string) => run(() => commands.onDeleteTaskRelationship?.(id)),
  }
}

type Editing = ReturnType<typeof useTaskRelationshipEditing>

export function TaskRelationshipEditor({ task, editing }: { task: Task; editing: Editing }) {
  if (!editing.canCreate) {return null}
  const draft = editing.draftFor(task.id)
  const relationships = editing.relationshipsFor(task.id)
  const summary = summarizeTaskRelationships(task.id, relationships)
  const additionalCounts = summary.duplicates || summary.duplicatedBy || summary.references || summary.referencedBy
  return (
    <section>
      <h3 className="sr">Relationships <span className="sr">for {task.title}</span></h3>
      <span aria-label={`Relationship summary for ${task.title}`}>
        {`Blocks ${summary.blocks}; Blocked by ${summary.blockedBy}; Related ${summary.related}${
          additionalCounts ? `; Duplicates ${summary.duplicates}; Duplicated by ${summary.duplicatedBy}; References ${summary.references}; Referenced by ${summary.referencedBy}` : ''
        }`}
      </span>
      <form onSubmit={event => {event.preventDefault(); editing.create(task.id)}}>
        <label htmlFor={`relationship-type-${task.id}`}>Relationship type <span className="sr">from {task.title}</span></label>
        <select id={`relationship-type-${task.id}`} value={draft.type} onChange={event => editing.changeType(task.id, event.target.value)}>
          <option value="blocks">Blocks</option>
          <option value="related">Related</option>
          <option value="duplicates">Duplicates</option>
          <option value="references">References</option>
        </select>
        <label htmlFor={`relationship-target-${task.id}`}>Relationship target <span className="sr">from {task.title}</span></label>
        <select id={`relationship-target-${task.id}`} value={draft.targetId} onChange={event => editing.changeTarget(task.id, event.target.value)}>
          <option value="">Select task</option>
          {editing.activeTasks.map(candidate => candidate.id !== task.id ? (
            <option key={candidate.id} value={candidate.id}>Target: {candidate.title}</option>
          ) : null)}
        </select>
        <button type="submit">Add relationship <span className="sr">from {task.title}</span></button>
      </form>
      {relationships.length > 0 ? (
        <ul>
          {relationships.map(relationship => (
            <li key={relationship.id}>
              <span>{editing.label(relationship, task.id)}</span>
              {editing.canDelete && relationship.sourceTaskId === task.id ? (
                <button type="button" onClick={() => editing.remove(relationship.id)} aria-label={`Delete relationship ${relationship.id}`}>Remove</button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
