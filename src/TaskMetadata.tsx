import type { Task } from './domain/task'
import { WorkspaceIcon } from './WorkspaceIcon'

export interface TaskDirectory {
  tags: ReadonlyMap<string, string>
  people: ReadonlyMap<string, string>
}

function tone(name: string) {
  return Array.from(name).reduce((sum, char) => sum + char.charCodeAt(0), 0) % 6
}

export function TaskMetadata({ task, directory }: { task: Task; directory: TaskDirectory }) {
  const tags = task.tagIds?.flatMap(id => directory.tags.get(id) ?? []) ?? []
  const names = task.assigneeIds?.flatMap(id => directory.people.get(id) ?? []) ?? []
  const checks = task.checklist ?? []
  if (!tags.length && !names.length && !checks.length) {return null}
  return <div className="task-meta">
    {tags.slice(0, 2).map((name, index) => <span key={index} className="tag-chip" data-tone={tone(name)} title={name}>{name}</span>)}
    {tags.length > 2 ? <small title={tags.slice(2).join(', ')}>+{tags.length - 2}</small> : null}
    {checks.length ? <small className="check-progress"><WorkspaceIcon name="workspace-content" />{checks.filter(item => item.completed).length}/{checks.length}</small> : null}
    {names.length ? <span className="avatars" title={names.join(', ')}>
      {names.slice(0, 3).map((name, index) => <span key={index} data-tone={tone(name)} aria-label={name}>
        {name.split(/\s+/).slice(0, 2).map(part => part.charAt(0).toUpperCase()).join('')}
      </span>)}
      {names.length > 3 ? <small>+{names.length - 3}</small> : null}
    </span> : null}
  </div>
}
