import { useRef, useState } from 'react'
import { WorkspaceIcon } from './WorkspaceIcon'
import type { Project } from './domain/project'
import type { TaskList } from './domain/task-list'
import type { Task } from './domain/task'
import { errorMessage } from './workspace-ui-error'

export interface WorkspaceHierarchyCommands {
  onCreateProject?: (name: string) => void | boolean
  onRenameProject?: (projectId: string, name: string) => void | boolean
  onChangeProjectDescription?: (projectId: string, description: string | null) => void | boolean
  onCreateTaskList?: (projectId: string, name: string) => void | boolean
  onRenameTaskList?: (listId: string, name: string) => void | boolean
  onCreateTask?: (projectId: string, title: string, listId?: string) => void | boolean
  onCreateSubtask?: (taskId: string, title: string) => void | boolean
}

function useDrafts() {
  const [values, setValues] = useState(new Map<string, string>())
  return {
    value: (id: string, fallback = '') => values.get(id) ?? fallback,
    change: (id: string, value: string) => setValues(current => new Map(current).set(id, value)),
    clear: (id: string) => setValues(current => {
      const next = new Map(current)
      next.delete(id)
      return next
    }),
  }
}

/** Keep drafts above the filtered project/task views so navigation never discards uncommitted edits. */
export function useWorkspaceHierarchyEditing(commands: WorkspaceHierarchyCommands, reportError: (message: string | null) => void) {
  const [projectName, setProjectName] = useState('')
  const projectNames = useDrafts()
  const projectDescriptions = useDrafts()
  const newLists = useDrafts()
  const listNames = useDrafts()
  const taskTitles = useDrafts()
  const taskLists = useDrafts()
  const subtaskTitles = useDrafts()

  function save(command: () => void | boolean, clear: () => void) {
    try {
      if (command() === false) {return}
      clear()
      reportError(null)
      return true
    } catch (error) {
      reportError(errorMessage(error))
    }
  }

  function selectedList(projectId: string, lists: ReadonlyArray<TaskList>) {
    const id = taskLists.value(projectId)
    return lists.some(list => list.id === id && list.projectId === projectId) ? id : ''
  }

  return {
    project: {
      canCreate: !!commands.onCreateProject,
      canRename: !!commands.onRenameProject,
      canDescribe: !!commands.onChangeProjectDescription,
      newName: projectName,
      changeNew: setProjectName,
      create: () => save(() => commands.onCreateProject?.(projectName), () => setProjectName('')),
      name: (project: Project) => projectNames.value(project.id, project.name),
      changeName: projectNames.change,
      rename: (project: Project) => save(() => commands.onRenameProject?.(project.id, projectNames.value(project.id, project.name)), () => projectNames.clear(project.id)),
      description: (project: Project) => projectDescriptions.value(project.id, project.description ?? ''),
      changeDescription: projectDescriptions.change,
      describe: (project: Project) => save(() => commands.onChangeProjectDescription?.(project.id, projectDescriptions.value(project.id, project.description ?? '') || null), () => projectDescriptions.clear(project.id)),
    },
    list: {
      canCreate: !!commands.onCreateTaskList,
      canRename: !!commands.onRenameTaskList,
      newName: newLists.value,
      changeNew: newLists.change,
      create: (projectId: string) => save(() => commands.onCreateTaskList?.(projectId, newLists.value(projectId)), () => newLists.clear(projectId)),
      name: (list: TaskList) => listNames.value(list.id, list.name),
      changeName: listNames.change,
      rename: (list: TaskList) => save(() => commands.onRenameTaskList?.(list.id, listNames.value(list.id, list.name)), () => listNames.clear(list.id)),
    },
    task: {
      canCreate: !!commands.onCreateTask,
      canCreateSubtask: !!commands.onCreateSubtask,
      title: taskTitles.value,
      changeTitle: taskTitles.change,
      selectedList,
      changeList: taskLists.change,
      create: (projectId: string, lists: ReadonlyArray<TaskList>, fixed?: TaskList) => save(
        () => commands.onCreateTask?.(projectId, taskTitles.value(projectId), fixed?.id || selectedList(projectId, lists) || undefined),
        () => taskTitles.clear(projectId),
      ),
      subtaskTitle: subtaskTitles.value,
      changeSubtaskTitle: subtaskTitles.change,
      createSubtask: (taskId: string) => save(() => commands.onCreateSubtask?.(taskId, subtaskTitles.value(taskId)), () => subtaskTitles.clear(taskId)),
    },
  }
}

type Editing = ReturnType<typeof useWorkspaceHierarchyEditing>

export function ProjectCreator({ editing, onCreated }: { editing: Editing['project']; onCreated: () => void }) {
  if (!editing.canCreate) {return null}
  return (
    <form id="project-create" onSubmit={event => {
      event.preventDefault()
      if (editing.create()) {onCreated()}
    }}>
      <label htmlFor="project-name">List name</label>
      <input autoComplete="off" placeholder="List name" id="project-name" value={editing.newName} onChange={event => editing.changeNew(event.target.value)} />
      <button type="submit">Create list</button>
    </form>
  )
}

export function ProjectEditor({ project, editing }: { project: Project; editing: Editing['project'] }) {
  return (
    <>
      {editing.canRename ? (
        <form onSubmit={event => {event.preventDefault(); editing.rename(project)}}>
          <label htmlFor={`project-edit-${project.id}`}>Name<span className="sr"> for {project.name}</span></label>
          <input id={`project-edit-${project.id}`} value={editing.name(project)} onChange={event => editing.changeName(project.id, event.target.value)} />
          {editing.name(project) !== project.name && (
            <button type="submit" aria-label={`Save list name for ${project.name}`}> Save name</button>
          )}
        </form>
      ) : null}
      {editing.canDescribe ? (
        <form onSubmit={event => {event.preventDefault(); editing.describe(project)}}>
          <label htmlFor={`project-description-${project.id}`}>Description<span className="sr"> for {project.name}</span></label>
          <textarea placeholder="What is this list about?" id={`project-description-${project.id}`} value={editing.description(project)} onChange={event => editing.changeDescription(project.id, event.target.value)} />
          {editing.description(project) !== (project.description ?? '') && (
            <button type="submit" aria-label={`Save list description for ${project.name}`}> Save description</button>
          )}
        </form>
      ) : null}
    </>
  )
}

export function ListCreator({ project, editing }: { project: Project; editing: Editing['list'] }) {
  if (!editing.canCreate) {return null}
  return (
    <form onSubmit={event => {event.preventDefault(); editing.create(project.id)}}>
      <label htmlFor={`list-name-${project.id}`}>Section name<span className="sr"> for {project.name}</span></label>
      <input id={`list-name-${project.id}`} value={editing.newName(project.id)} onChange={event => editing.changeNew(project.id, event.target.value)} />
      <button type="submit" aria-label={`Add section to ${project.name}`}> Add section</button>
    </form>
  )
}

export function ListEditor({ list, editing }: { list: TaskList; editing: Editing['list'] }) {
  const editor = useRef<HTMLDetailsElement>(null)
  if (!editing.canRename) {return null}
  return (
    <details className="list-rename" ref={editor}>
      <summary aria-label={`Rename section ${list.name}`} title="Rename section"><WorkspaceIcon name="pencil" /></summary>
      <form onSubmit={event => {
        event.preventDefault()
        if (editing.rename(list) && editor.current) {
          editor.current.open = false
          editor.current.querySelector('summary')?.focus()
        }
      }}>
        <label htmlFor={`list-edit-${list.id}`}>Name<span className="sr"> for section {list.name}</span></label>
        <input id={`list-edit-${list.id}`} value={editing.name(list)} onChange={event => editing.changeName(list.id, event.target.value)} />
        <button type="submit" aria-label={`Save section name for ${list.name}`}>Save name</button>
      </form>
    </details>
  )
}

export function TaskCreator({ project, lists, editing, focusedList }: { focusedList?: TaskList; project: Project; lists: ReadonlyArray<TaskList>; editing: Editing['task'] }) {
  if (!editing.canCreate) {return null}
  return (
    <form className="task-composer" onSubmit={event => {
      event.preventDefault()
      if (editing.create(project.id, lists, focusedList)) {
        event.currentTarget.querySelector<HTMLInputElement>('input')?.focus()
      }
    }}>
      {!focusedList && lists.length > 0 ? (
        <>
          <label htmlFor={`new-task-list-${project.id}`}>Section for new task in {project.name}</label>
          <select id={`new-task-list-${project.id}`} value={editing.selectedList(project.id, lists)} onChange={event => editing.changeList(project.id, event.target.value)}>
            <option value="">No section</option>
            {lists.map(list => <option key={list.id} value={list.id}>{list.name}</option>)}
          </select>
        </>
      ) : null}
      <label htmlFor={`task-title-${project.id}`}>Task title for {project.name}</label>
      <input aria-keyshortcuts="Shift+N" autoComplete="off" placeholder="Task name" id={`task-title-${project.id}`} value={editing.title(project.id)} onChange={event => editing.changeTitle(project.id, event.target.value)} />
      <button type="submit"><span aria-hidden="true">+</span> Add task</button>
    </form>
  )
}

export function SubtaskCreator({ task, editing }: { task: Task; editing: Editing['task'] }) {
  if (!editing.canCreateSubtask) {return null}
  return (
    <form className="quick-entry" onSubmit={event => {event.preventDefault(); editing.createSubtask(task.id)}}>
      <label className="sr" htmlFor={`subtask-title-${task.id}`}>Subtask title <span className="sr">for {task.title}</span></label>
      <input placeholder="Subtask title" id={`subtask-title-${task.id}`} value={editing.subtaskTitle(task.id)} onChange={event => editing.changeSubtaskTitle(task.id, event.target.value)} />
      <button type="submit">Add subtask <span className="sr">to {task.title}</span></button>
    </form>
  )
}
