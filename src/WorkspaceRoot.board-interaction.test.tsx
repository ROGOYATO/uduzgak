/** @vitest-environment jsdom */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { createWorkspaceCommands } from './application/workspace-commands'
import { createWorkspaceStore } from './application/workspace-store'
import type { KeyValueStore } from './persistence/workspace-storage'
import { WorkspaceRoot } from './WorkspaceRoot'

async function fixture() {
  const data = new Map<string, string>()
  let failWrites = false
  const storage: KeyValueStore = {
    getItem: key => data.get(key) ?? null,
    setItem(key, value) {
      if (failWrites) {throw new Error('Storage unavailable')}
      data.set(key, value)
    },
  }
  const store = createWorkspaceStore(storage)
  let sequence = 0
  const commands = createWorkspaceCommands(store, {
    nextId: () => `board-${++sequence}`,
    now: () => '2026-10-26T12:00:00.000Z',
  })
  const project = commands.addProject('Board project')
  const task = commands.addTask(project.id, 'Alpha notes')
  const user = userEvent.setup()
  render(<WorkspaceRoot store={store} commands={commands} />)
  await user.selectOptions(screen.getByLabelText('Task view'), 'board')
  return {
    store, commands, project, task, user,
    status: () => store.getState().tasks.find(t => t.id === task.id)?.status,
    failWrites: (fail = true) => {failWrites = fail},
  }
}

const feedback = () => screen.getByRole('status', { name: 'Board drag result' })
const undo = () => screen.queryByRole('button', { name: 'Undo Board status change' })
const action = (name: string) => screen.getByRole('button', { name })
const selector = () => screen.getByLabelText('Status for Alpha notes')
const column = (label: string) => screen.getByLabelText(`Drop task into ${label}`)
const drop = (target: HTMLElement, id: string) => {
  fireEvent.drop(target, { dataTransfer: { getData: () => id } })
}

it('moves through all quick status transitions, announces and focuses each, and undoes the latest move only', async () => {
  const { status } = await fixture()
  expect(feedback().getAttribute('aria-atomic')).toBe('true')
  expect(document.getElementById(selector().getAttribute('aria-describedby') ?? '')?.textContent).toContain('without dragging')
  for (const [next, label] of [
    ['doing', 'Doing'], ['done', 'Done'], ['todo', 'To do'],
    ['done', 'Done'], ['doing', 'Doing'], ['todo', 'To do'],
  ]) {
    fireEvent.change(selector(), { target: { value: next } })
    expect(status()).toBe(next)
    expect(feedback().textContent).toContain('Moved Alpha notes to ' + label)
    expect(document.activeElement).toBe(selector())
    expect(column(label).textContent).toContain('1 task')
    expect(within(column(label)).getByRole('list', { name: label + ' tasks' }).contains(selector())).toBe(true)
  }
  expect(undo()?.getAttribute('title')).toContain('Alpha notes to Doing')
  fireEvent.click(undo()!, { detail: 0 })
  expect(status()).toBe('doing')
  expect(feedback().textContent).toContain('Restored Alpha notes to Doing')
  expect(document.activeElement).toBe(selector())
  expect(undo()).toBeNull()
})

it('mounts date editors only for an expanded card and retains saved dates after closing', async () => {
  const { user } = await fixture()
  const dates = screen.getByLabelText('Dates for Alpha notes')
  expect(screen.queryByLabelText('Due date for Alpha notes')).toBeNull()
  await user.click(dates)
  const due = await screen.findByLabelText('Due date for Alpha notes')
  fireEvent.change(due, { target: { value: '2026-12-30' } })
  expect(dates.textContent).toContain('Due Dec 30')
  await user.click(dates)
  await waitFor(() => expect(screen.queryByLabelText('Due date for Alpha notes')).toBeNull())
  await user.click(dates)
  expect((await screen.findByLabelText<HTMLInputElement>('Due date for Alpha notes')).value).toBe('2026-12-30')
})

it('validates Board drops and preserves a valid Undo after rejected or no-op drops and dismissal', async () => {
  const { store, commands, user, task, status } = await fixture()
  expect(column('To do').textContent).toContain('1 task')
  expect(column('Doing').textContent).toContain('Drop a task here')
  for (const label of ['To do', 'Doing', 'Done']) {
    expect(screen.getByRole('group', { name: label + ' Board column' })).toBeTruthy()
  }
  drop(column('Doing'), '')
  expect(feedback().textContent).toContain('No task selected')
  drop(column('Doing'), 'unknown')
  expect(feedback().textContent).toContain('Task is no longer available')
  act(() => {commands.addProject('Other board')})
  const other = screen.getByRole('heading', { name: 'Other board' }).closest('section')!
  const own = screen.getByRole('heading', { name: 'Board project' }).closest('section')!
  drop(within(other).getByLabelText('Drop task into Doing'), task.id)
  expect(feedback().textContent).toContain('Cannot move tasks between project boards')
  expect(status()).toBe('todo')
  const transfer = new Map<string, string>()
  const dataTransfer = { setData: (type: string, value: string) => transfer.set(type, value), getData: (type: string) => transfer.get(type) ?? '', effectAllowed: '' }
  fireEvent.dragStart(screen.getByLabelText('To do board task Alpha notes'), { dataTransfer })
  const doing = within(own).getByLabelText('Drop task into Doing')
  fireEvent.dragOver(within(other).getByLabelText('Drop task into Doing'), { dataTransfer })
  expect(document.querySelector('.is-drop-target')).toBeNull()
  fireEvent.dragOver(doing, { dataTransfer })
  expect(doing.classList.contains('is-drop-target')).toBe(true)
  fireEvent.dragEnd(screen.getByLabelText('To do board task Alpha notes'))
  expect(document.querySelector('.is-drop-target')).toBeNull()
  fireEvent.dragStart(screen.getByLabelText('To do board task Alpha notes'), { dataTransfer })
  fireEvent.dragOver(doing, { dataTransfer })
  fireEvent.drop(doing, { dataTransfer })
  expect(document.querySelector('.is-drop-target')).toBeNull()
  expect(status()).toBe('doing')
  expect(store.getState().tasks).toHaveLength(1)
  expect(feedback().textContent).toContain('Moved Alpha notes into doing')
  drop(doing, task.id)
  expect(feedback().textContent).toContain('already in Doing')
  drop(doing, 'unknown')
  expect(undo()).toBeTruthy()
  await user.click(action('Dismiss Board status message'))
  expect(feedback().textContent).toBe('')
  await user.click(undo()!)
  expect(status()).toBe('todo')
})

it('retains an unused reversal across a view switch but invalidates it after another edit', async () => {
  const { user, commands, task, status } = await fixture()
  await user.selectOptions(selector(), 'doing')
  await user.selectOptions(screen.getByLabelText('Task view'), 'list')
  expect(undo()).toBeNull()
  expect(selector().hasAttribute('aria-describedby')).toBe(false)
  await user.selectOptions(screen.getByLabelText('Task view'), 'board')
  await user.click(undo()!)
  expect(status()).toBe('todo')
  await user.selectOptions(selector(), 'doing')
  await user.selectOptions(selector(), 'done')
  expect(feedback().textContent).toBe('Moved Alpha notes to Done')
  expect(document.activeElement).toBe(selector())
  expect(undo()?.getAttribute('title')).toContain('Alpha notes to Doing')
  await user.selectOptions(selector(), 'doing')
  act(() => {commands.archiveTask(task.id)})
  expect(undo()).toBeNull()
})

it('clears all Board filters without losing sort or view and restores keyboard focus', async () => {
  const { user, commands, project } = await fixture()
  act(() => {
    commands.addTask(project.id, 'Beta review')
    commands.addCustomField('Reviewed', 'checkbox')
  })
  const search = screen.getByLabelText<HTMLInputElement>('Search tasks')
  await user.click(action('Show task filters'))
  const sort = screen.getByLabelText<HTMLSelectElement>('Sort tasks')
  const view = screen.getByLabelText<HTMLSelectElement>('Task view')
  const status = screen.getByLabelText<HTMLSelectElement>('Filter by status')
  const priority = screen.getByLabelText<HTMLSelectElement>('Filter by priority')
  const due = screen.getByLabelText<HTMLSelectElement>('Filter by due date')
  const custom = screen.getByLabelText<HTMLSelectElement>('Custom field filter')
  await user.selectOptions(sort, 'title')
  await user.type(search, 'Alpha')
  expect(screen.getByRole('status', { name: 'Board visible summary' }).textContent).toContain('1 of 2 tasks visible')
  await user.selectOptions(status, 'done')
  await user.selectOptions(priority, 'high')
  await user.selectOptions(due, 'withDueDate')
  await user.selectOptions(custom, within(custom).getByRole<HTMLOptionElement>('option', { name: 'Reviewed' }))
  const reset = action('Show all Board tasks')
  expect(reset.getAttribute('aria-description')).toContain('current view')
  expect(reset.tabIndex).toBe(0)
  await user.click(reset)
  expect([search.value, status.value, priority.value, due.value, custom.value]).toEqual(['', 'all', 'all', 'all', ''])
  expect([sort.value, view.value]).toEqual(['title', 'board'])
  expect(screen.getByRole('status', { name: 'Board visible summary' }).textContent).toContain('2 of 2 tasks visible')
  expect(feedback().textContent).toContain('Board filters cleared')
  expect(document.activeElement).toBe(search)
  expect(screen.queryByRole('button', { name: 'Show all Board tasks' })).toBeNull()
  await user.selectOptions(status, 'todo')
  fireEvent.change(selector(), { target: { value: 'doing' } })
  expect(screen.queryByLabelText('Status for Alpha notes')).toBeNull()
  expect(document.activeElement).toBe(search)
})

it('does not announce a successful move or create Undo when persistence fails', async () => {
  const { user, status, failWrites } = await fixture()
  failWrites()
  await user.selectOptions(selector(), 'doing')
  expect(status()).toBe('todo')
  expect(screen.getByRole('alert').textContent).toContain('Storage unavailable')
  expect(feedback().textContent).toContain('Could not move')
  expect(undo()).toBeNull()
})

it('lets the user retry Undo after a rejected save', async () => {
  const { user, status, failWrites } = await fixture()
  await user.selectOptions(selector(), 'doing')
  failWrites()
  await user.click(undo()!)
  expect(status()).toBe('doing')
  expect(feedback().textContent).toContain('Storage unavailable')
  failWrites(false)
  await user.click(undo()!)
  expect(status()).toBe('todo')
  expect(undo()).toBeNull()
})

it('does not offer a partial reversal of recurring completion', async () => {
  const { user, store, commands, task, status } = await fixture()
  act(() => {
    commands.changeTaskDueDate(task.id, '2026-10-26')
    commands.changeTaskRecurrence(task.id, { unit: 'day', interval: 1 })
  })
  await user.selectOptions(selector(), 'done')
  expect(status()).toBe('done')
  expect(store.getState().tasks).toHaveLength(2)
  expect(undo()).toBeNull()
})

it('does not offer Undo when automation runs on either the forward or inverse move', async () => {
  const { user, commands, store, task, status } = await fixture()
  act(() => {commands.addAutomation('Priority when Doing', {
    enabled: true,
    trigger: { kind: 'task.statusChanged' },
    conditions: [{ kind: 'status', status: 'doing' }],
    actions: [{ kind: 'priority.set', priority: 'high' }],
  })})
  await user.selectOptions(selector(), 'doing')
  expect(status()).toBe('doing')
  expect(store.getState().tasks.find(t => t.id === task.id)?.priority).toBe('high')
  expect(undo()).toBeNull()
  await user.selectOptions(selector(), 'done')
  expect(status()).toBe('done')
  expect(undo()).toBeNull()
})
