import { WorkspaceIcon } from './WorkspaceIcon'
import { useState } from 'react'
import type { Task } from './domain/task'
import type { ChecklistItem } from './domain/checklist'
import type { MoveDirection } from './domain/manual-order'
import { errorMessage } from './workspace-ui-error'

export interface TaskChecklistCommands {
  onAddChecklistItem?: (taskId: string, text: string) => void | boolean
  onRenameChecklistItem?: (taskId: string, itemId: string, text: string) => void | boolean
  onChangeChecklistItemCompleted?: (taskId: string, itemId: string, completed: boolean) => void | boolean
  onDeleteChecklistItem?: (taskId: string, itemId: string) => void | boolean
  onMoveChecklistItem?: (taskId: string, itemId: string, direction: MoveDirection) => void | boolean
}

export function useTaskChecklistEditing(commands: TaskChecklistCommands, reportError: (message: string | null) => void) {
  const [newItems, setNewItems] = useState<Record<string, string>>({})
  const [edits, setEdits] = useState<Record<string, Record<string, string>>>({})

  function newText(taskId: string) { return newItems[taskId] ?? '' }
  function changeNew(taskId: string, text: string) {
    setNewItems(current => ({ ...current, [taskId]: text }))
  }
  function itemText(taskId: string, item: ChecklistItem) {
    return edits[taskId]?.[item.id] ?? item.text
  }
  function changeItem(taskId: string, itemId: string, text: string) {
    setEdits(current => ({ ...current, [taskId]: { ...current[taskId], [itemId]: text } }))
  }

  function run(command: () => void | boolean, accepted?: () => void) {
    try {
      if (command() === false) {return}
      accepted?.()
      reportError(null)
    } catch (error) {
      reportError(errorMessage(error))
    }
  }

  function clearItem(taskId: string, itemId: string) {
    setEdits(current => {
      const taskEdits = { ...current[taskId] }
      delete taskEdits[itemId]
      const next = { ...current }
      if (Object.keys(taskEdits).length === 0) {delete next[taskId]}
      else {next[taskId] = taskEdits}
      return next
    })
  }

  return {
    canAdd: !!commands.onAddChecklistItem,
    canRename: !!commands.onRenameChecklistItem,
    canComplete: !!commands.onChangeChecklistItemCompleted,
    canDelete: !!commands.onDeleteChecklistItem,
    canMove: !!commands.onMoveChecklistItem,
    newText, changeNew, itemText, changeItem,
    add: (taskId: string) => run(() => commands.onAddChecklistItem?.(taskId, newText(taskId)), () => changeNew(taskId, '')),
    rename: (taskId: string, item: ChecklistItem) => run(() => commands.onRenameChecklistItem?.(taskId, item.id, itemText(taskId, item)), () => clearItem(taskId, item.id)),
    complete: (taskId: string, itemId: string, completed: boolean) => commands.onChangeChecklistItemCompleted?.(taskId, itemId, completed),
    move: (taskId: string, itemId: string, direction: MoveDirection) => commands.onMoveChecklistItem?.(taskId, itemId, direction),
    remove: (taskId: string, itemId: string) => commands.onDeleteChecklistItem?.(taskId, itemId),
  }
}

type Editing = ReturnType<typeof useTaskChecklistEditing>

export function TaskChecklistEditor({ task, editing }: { task: Task; editing: Editing }) {
  if (!editing.canAdd) {return null}
  const checklist = task.checklist ?? []
  const completed = checklist.filter(item => item.completed).length

  return (
    <details className="task-checklist" open={checklist.length > 0 || undefined}>
      <summary>
        <WorkspaceIcon name="workspace-content" />Checklist
        {checklist.length > 0 && <small aria-label={`Checklist progress for ${task.title}`}>{completed}/{checklist.length}<span className="sr"> checklist items complete</span></small>}
      </summary>
      <div>
        {checklist.length > 0 && <progress aria-label="Checklist completion" value={completed} max={checklist.length} />}
        <form className="quick-entry" onSubmit={event => {event.preventDefault(); editing.add(task.id)}}>
          <label className="sr" htmlFor={`checklist-new-${task.id}`}>Checklist item <span className="sr">for {task.title}</span></label>
          <input placeholder="Add an item" id={`checklist-new-${task.id}`} value={editing.newText(task.id)}
            onChange={event => editing.changeNew(task.id, event.target.value)} />
          <button type="submit" aria-label={`Add checklist item to ${task.title}`}><WorkspaceIcon name="plus" />Add</button>
        </form>
        {checklist.length > 0 && (
          <ul>
            {checklist.map(item => (
              <li className="check-row" key={item.id}>
                <span className={editing.canRename ? "sr" : undefined}>{item.text}</span>
                {editing.canMove ? (
                  <>
                    <button type="button" onClick={() => editing.move(task.id, item.id, 'up')} aria-label={`Move checklist item ${item.text} up in ${task.title}`}> ↑</button>
                    <button type="button" onClick={() => editing.move(task.id, item.id, 'down')} aria-label={`Move checklist item ${item.text} down in ${task.title}`}> ↓</button>
                  </>
                ) : null}
                {editing.canComplete ? (
                  <>
                    <label className="sr" htmlFor={`checklist-complete-${task.id}-${item.id}`}>Checklist item {item.text} complete</label>
                    <input id={`checklist-complete-${task.id}-${item.id}`} type="checkbox" checked={item.completed}
                      onChange={event => editing.complete(task.id, item.id, event.target.checked)} />
                  </>
                ) : null}
                {editing.canRename ? (
                  <form onSubmit={event => {event.preventDefault(); editing.rename(task.id, item)}}>
                    <label className="sr" htmlFor={`checklist-edit-${task.id}-${item.id}`}>Checklist text for {item.text} in {task.title}</label>
                    <input id={`checklist-edit-${task.id}-${item.id}`} value={editing.itemText(task.id, item)}
                      onChange={event => editing.changeItem(task.id, item.id, event.target.value)} />
                    {editing.itemText(task.id, item) !== item.text && (
                      <button type="submit" aria-label={`Save checklist item ${item.text}`} title="Save"><WorkspaceIcon name="check" /></button>
                    )}
                  </form>
                ) : null}
                {editing.canDelete ? (
                  <button type="button" onClick={() => editing.remove(task.id, item.id)} aria-label={`Delete checklist item ${item.text} from ${task.title}`} title="Delete"><WorkspaceIcon name="trash" /></button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  )
}
