import { useEffect, useRef, useState } from 'react'
import type { DragEvent } from 'react'
import { maxNote, maxTitle } from '../shared/task-list.mjs'
import type { Status, Task, TaskEdit } from '../shared/task-list.mjs'
import { change, read } from './api'
import type { Node, People } from './api'
import { dueDate } from './format'
import { useLive, useStored } from './hooks'
import { Icon } from './icons'
import { parentOf } from './paths'
import { Dialog, Menu, Notice } from './ui'
import { useWorkspace } from './workspace'

const columns: Array<{ status: Status; name: string }> = [
  { status: 'todo', name: 'To do' }, { status: 'doing', name: 'Doing' }, { status: 'done', name: 'Done' },
]
const dragType = 'application/x-uduzgak-task'

type Edit = (edit: TaskEdit) => Promise<string | undefined>
interface RowProps { task: Task; editable: boolean; edit: Edit; open: (task: Task) => void }

function Tags({ task }: { task: Task }) {
  const due = task.due ? dueDate(task.due) : undefined
  const late = due?.late && task.status !== 'done'
  return <span className="tags">
    {task.priority && <span data-priority={task.priority}><Icon name="flag" />{task.priority === 'high' ? 'High' : 'Low'}</span>}
    {due && <span data-late={late}><Icon name="date" />{late && 'Late, '}{due.label}</span>}
    {task.assignee && <span>@{task.assignee}</span>}
    {task.note && <span title="Has a note"><Icon name="note" /><span className="hidden">Has a note</span></span>}
  </span>
}

function dragSource(task: Task, editable: boolean) {
  return {
    draggable: editable,
    onDragStart(event: DragEvent) {
      event.dataTransfer.setData(dragType, task.id)
      event.dataTransfer.effectAllowed = 'move'
    },
  }
}

function dropTarget(drop: (id: string) => void) {
  return {
    onDragOver(event: DragEvent<HTMLElement>) {
      if (!event.dataTransfer.types.includes(dragType)) {return}
      event.preventDefault()
      event.currentTarget.dataset.drop = 'true'
    },
    onDragLeave(event: DragEvent<HTMLElement>) {delete event.currentTarget.dataset.drop},
    onDrop(event: DragEvent<HTMLElement>) {
      const id = event.dataTransfer.getData(dragType)
      delete event.currentTarget.dataset.drop
      if (!id) {return}
      event.preventDefault()
      event.stopPropagation()
      drop(id)
    },
  }
}

function Check({ task, editable, edit }: Omit<RowProps, 'open'>) {
  return <input type="checkbox" aria-label={task.title} checked={task.status === 'done'} disabled={!editable}
    ref={element => {if (element) {element.indeterminate = task.status === 'doing'}}}
    onChange={event => {void edit({ id: task.id, changes: { status: event.target.checked ? 'done' : 'todo' } })}} />
}

function TaskRow({ task, above, below, editable, edit, open }: RowProps & { above?: Task; below?: Task }) {
  return <li data-status={task.status} {...dragSource(task, editable)}
    {...(editable ? dropTarget(id => {void edit({ id, before: task.id })}) : {})}>
    <Check task={task} editable={editable} edit={edit} />
    <button type="button" className="task-title" onClick={() => open(task)}><span>{task.title}</span><Tags task={task} /></button>
    {editable && <Menu label={'Actions for ' + task.title}>
      {columns.map(({ status, name }) => status !== task.status &&
        <button type="button" key={status} onClick={() => {void edit({ id: task.id, changes: { status } })}}>Mark as {name.toLowerCase()}</button>)}
      {above && <button type="button" onClick={() => {void edit({ id: task.id, before: above.id })}}>Move up</button>}
      {below && <button type="button" onClick={() => {void edit({ id: below.id, before: task.id })}}>Move down</button>}
      <button type="button" className="danger" onClick={() => {void edit({ id: task.id, remove: true })}}>Delete</button>
    </Menu>}
  </li>
}

function Rows({ tasks, ...row }: Omit<RowProps, 'task'> & { tasks: Array<Task> }) {
  return <ul className="tasks">{tasks.map((task, index) =>
    <TaskRow key={task.id} task={task} above={tasks[index - 1]} below={tasks[index + 1]} {...row} />)}</ul>
}

function TaskList({ tasks, ...row }: Omit<RowProps, 'task'> & { tasks: Array<Task> }) {
  const remaining = tasks.filter(task => task.status !== 'done')
  const done = tasks.filter(task => task.status === 'done')
  return <>
    {remaining.length > 0 && <Rows tasks={remaining} {...row} />}
    {done.length > 0 && <details className="done" open={remaining.length === 0 || done.length < 6}>
      <summary>Done <span className="count">{done.length}</span></summary>
      <Rows tasks={done} {...row} />
    </details>}
  </>
}

function Board({ tasks, editable, edit, open }: Omit<RowProps, 'task'> & { tasks: Array<Task> }) {
  return <div className="board">{columns.map(({ status, name }) => {
    const cards = tasks.filter(task => task.status === status)
    return <section key={status} aria-label={name} {...(editable ? dropTarget(id => {void edit({ id, changes: { status } })}) : {})}>
      <h2>{name} <span className="count">{cards.length}</span></h2>
      <ul>{cards.map(task => <li key={task.id} {...dragSource(task, editable)}>
        <button type="button" className="card" onClick={() => open(task)}>{task.title}<Tags task={task} /></button>
      </li>)}</ul>
    </section>
  })}</div>
}

function useNames(node: Node) {
  const [people, setPeople] = useState<People>()
  useEffect(() => {
    // Suggestions only. The field still takes any username.
    void read('people', parentOf(node.path)).then(setPeople, () => undefined)
  }, [node.path])
  return people ? [people.owner, ...people.members.flatMap(member => member.access === 'none' ? [] : [member.username])] : []
}

function TaskDialog({ task, node, edit, close }: { task: Task; node: Node; edit: Edit; close: () => void }) {
  const editable = node.access === 'edit'
  const names = useNames(node)
  async function save(data: FormData) {
    const text = (name: string) => String(data.get(name)).trim()
    const changes = {
      title: text('title'), status: columns.find(({ status }) => status === text('status'))?.status,
      priority: (['high', 'low'] as const).find(priority => priority === text('priority')) ?? null,
      assignee: text('assignee').replace(/^@/, '').toLowerCase() || null, due: text('due') || null, note: String(data.get('note')),
    }
    if (await edit({ id: task.id, changes })) {close()}
  }
  return <Dialog title="Task" close={close} side>
    <form onSubmit={event => {
      event.preventDefault()
      void save(new FormData(event.currentTarget))
    }}>
      <fieldset disabled={!editable}>
        <label>Title<input name="title" required maxLength={maxTitle} defaultValue={task.title} autoComplete="off" /></label>
        <div className="fields">
          <label>Status<select name="status" defaultValue={task.status}>
            {columns.map(({ status, name }) => <option key={status} value={status}>{name}</option>)}
          </select></label>
          <label>Priority<select name="priority" defaultValue={task.priority ?? ''}>
            <option value="high">High</option><option value="">Normal</option><option value="low">Low</option>
          </select></label>
          <label>Due<input type="date" name="due" defaultValue={task.due} /></label>
          <label>Assigned to<input name="assignee" list="names" defaultValue={task.assignee} placeholder="Nobody" autoCapitalize="none" autoComplete="off" spellCheck={false} /></label>
          <datalist id="names">{names.map(name => <option key={name} value={name} />)}</datalist>
        </div>
        <label>Note<textarea name="note" rows={8} maxLength={maxNote} defaultValue={task.note} /></label>
      </fieldset>
      {editable && <div className="actions">
        <button type="button" className="danger" onClick={() => {
          close()
          void edit({ id: task.id, remove: true })
        }}>Delete</button>
        <button type="submit" className="primary">Save</button>
      </div>}
    </form>
  </Dialog>
}

/** Any date in the future shows the format. */
const example = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10)

function AddTask({ edit }: { edit: Edit }) {
  const [title, setTitle] = useState('')
  const input = useRef<HTMLInputElement>(null)
  return <form className="add-task" onSubmit={event => {
    event.preventDefault()
    const text = title.trim()
    if (!text) {return}
    setTitle('')
    void edit({ add: { title: text, status: 'todo' } }).then(added => {if (!added) {setTitle(text)}})
    input.current?.focus()
  }}>
    <Icon name="plus" />
    <input ref={input} aria-label="New task" aria-describedby="add-hint" placeholder="Add a task" maxLength={maxTitle} autoComplete="off"
      value={title} onChange={event => setTitle(event.target.value)} />
    <button type="submit" disabled={!title.trim()}>Add</button>
    <small id="add-hint">End it with <code>!high</code>, <code>@name</code> or <code>due:{example}</code></small>
  </form>
}

export function ListView({ node }: { node: Node }) {
  const { perform, notify } = useWorkspace()
  const { data: tasks, error, set } = useLive(async () => (await read('list', node.path)).tasks, 3)
  const [stored, setView] = useStored('uduzgak.view.' + node.path)
  const view = stored === 'board' ? 'board' : 'list'
  const [opened, setOpened] = useState<Task>()
  const editable = node.access === 'edit'
  if (error) {return <Notice alert>{error}</Notice>}
  if (!tasks) {return null}

  const edit: Edit = async body => {
    let changed: string | undefined
    const removed = body.remove ? tasks.findIndex(task => task.id === body.id) : -1
    await perform(async () => {
      const answer = await change('list', node.path, body)
      set(answer.tasks)
      changed = answer.id ?? body.id
    })
    if (changed && removed >= 0) {
      const { id: _, ...task } = tasks[removed]
      const next = tasks[removed + 1]?.id
      notify('Deleted “' + task.title + '”.', async () => {
        const { id } = await change('list', node.path, { add: task })
        if (next && id) {await change('list', node.path, { id, before: next })}
        const answer = await read('list', node.path)
        set(answer.tasks)
        return answer
      })
    }
    return changed
  }
  const shown = { tasks, editable, edit, open: setOpened }
  return <div className="list" data-view={view}>
    <div className="toolbar">
      {editable && <AddTask edit={edit} />}
      <fieldset className="switch">
        <legend className="hidden">View</legend>
        {(['list', 'board'] as const).map(name => <label key={name}>
          <input type="radio" name="view" checked={view === name} onChange={() => setView(name)} />{name === 'list' ? 'List' : 'Board'}
        </label>)}
      </fieldset>
    </div>
    {!tasks.length && <p className="empty">{editable ? 'No tasks yet.' : 'There are no tasks in this list.'}</p>}
    {tasks.length > 0 && (view === 'board' ? <Board {...shown} /> : <TaskList {...shown} />)}
    {opened && <TaskDialog task={opened} node={node} edit={edit} close={() => setOpened(undefined)} />}
  </div>
}
