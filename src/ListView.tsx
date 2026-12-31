import { useEffect, useRef, useState } from 'react'
import { maxNote, maxTitle } from '../shared/task-list.mjs'
import type { Task } from '../shared/task-list.mjs'
import { change, read } from './api'
import type { Node, People } from './api'
import { Calendar } from './Calendar'
import { useLive, useStored } from './hooks'
import { Icon } from './icons'
import { parentOf } from './paths'
import { columns, dragSource, dropTarget, QuickAdd, Tags } from './tasks'
import type { Edit, TaskViewProps } from './tasks'
import { Dialog, Menu, Notice } from './ui'
import { useWorkspace } from './workspace'

interface RowProps extends TaskViewProps { task: Task }
interface ListProps extends TaskViewProps { tasks: Array<Task> }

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

function Rows({ tasks, ...row }: ListProps) {
  return <ul className="tasks">{tasks.map((task, index) =>
    <TaskRow key={task.id} task={task} above={tasks[index - 1]} below={tasks[index + 1]} {...row} />)}</ul>
}

function TaskList({ tasks, ...row }: ListProps) {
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

function Board({ tasks, editable, edit, open }: ListProps) {
  return <div className="board">{columns.map(({ status, name }) => {
    const cards = tasks.filter(task => task.status === status)
    return <section key={status} aria-label={name} {...(editable ? dropTarget(id => {void edit({ id, changes: { status } })}) : {})}>
      <h2>{name} <span className="count">{cards.length}</span></h2>
      <ul>{cards.map(task => <li key={task.id} {...dragSource(task, editable)}>
        <button type="button" className="card" onClick={() => open(task)}>{task.title}<Tags task={task} /></button>
      </li>)}</ul>
      {editable && <QuickAdd label={'Add to ' + name} add={title => edit({ add: { title, status } })}>Add task</QuickAdd>}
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
    <span className="box"><Icon name="plus" />
      <input ref={input} aria-label="New task" aria-describedby="add-hint" placeholder="Add a task" maxLength={maxTitle} autoComplete="off"
      value={title} onChange={event => setTitle(event.target.value)} />
      <button type="submit" className="primary" disabled={!title.trim()}>Add</button>
    </span>
    <small id="add-hint">End it with <code>!high</code>, <code>@name</code> or <code>due:{example}</code></small>
  </form>
}

const views = [{ id: 'list', name: 'List' }, { id: 'board', name: 'Board' }, { id: 'calendar', name: 'Calendar' }] as const

/** Matches every word, in the title, the note or a tag as it is written in the file. */
function matches(task: Task, filter: string) {
  const text = [task.title, task.note, task.priority && '!' + task.priority, task.assignee && '@' + task.assignee, task.due].join(' ').toLowerCase()
  return filter.toLowerCase().split(/\s+/).every(word => text.includes(word))
}

export function ListView({ node }: { node: Node }) {
  const { perform, notify } = useWorkspace()
  const { data: tasks, error, set } = useLive(async () => (await read('list', node.path)).tasks, 3)
  const [stored, setView] = useStored('uduzgak.view.' + node.path)
  const view = views.find(({ id }) => id === stored)?.id ?? 'list'
  const [filter, setFilter] = useState('')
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
  const found = tasks.filter(task => matches(task, filter))
  const shown = { tasks: found, editable, edit, open: setOpened }
  return <div className="list" data-view={view}>
    <div className="toolbar">
      {editable && <AddTask edit={edit} />}
      <fieldset className="switch">
        <legend className="hidden">View</legend>
        {views.map(({ id, name }) => <label key={id}>
          <input type="radio" name="view" checked={view === id} onChange={() => setView(id)} />{name}
        </label>)}
      </fieldset>
      {tasks.length > 0 && <label className="search">
        <Icon name="search" />
        <input type="search" value={filter} placeholder="Filter" aria-label="Filter tasks" title="Words, @name, !high or a date" onChange={event => setFilter(event.target.value)} />
      </label>}
    </div>
    {!tasks.length && view === 'list' && <p className="empty">{editable ? 'No tasks yet. Add the first one above.' : 'There are no tasks in this list.'}</p>}
    {tasks.length > 0 && !found.length && <p className="empty" role="status">No tasks match “{filter}”.</p>}
    {view === 'list' && <TaskList {...shown} />}
    {view === 'board' && <Board {...shown} />}
    {view === 'calendar' && <Calendar {...shown} />}
    {opened && <TaskDialog task={opened} node={node} edit={edit} close={() => setOpened(undefined)} />}
  </div>
}
