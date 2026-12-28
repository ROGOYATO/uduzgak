/** @vitest-environment jsdom */
import { openProjectManagement } from './openProjectManagement.test-helper'
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { createWorkspaceCommands } from './application/workspace-commands'
import { createWorkspaceStore } from './application/workspace-store'
import { WorkspaceRoot } from './WorkspaceRoot'

function fixture(dated = false) {
  const data = new Map<string, string>()
  const store = createWorkspaceStore({
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => {data.set(key, value)},
  })
  let sequence = 0
  const commands = createWorkspaceCommands(store, {
    nextId: () => `sample-${++sequence}`,
    now: () => '2026-12-26T12:00:00.000Z',
  })
  const project = commands.addProject('Studio')
  const list = commands.addTaskList(project.id, 'Launch')
  const task = commands.addTask(project.id, 'Review')
  if (dated) {commands.changeTaskDueDate(task.id, '2026-12-28')}
  render(<WorkspaceRoot store={store} commands={commands} />)
  return { store, list }
}

function click(name: string) {
  fireEvent.click(screen.getByRole('button', { name }))
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

it('scopes creation to the selected list and filters other tasks', () => {
  const { list, store } = fixture()
  fireEvent.click(screen.getByTitle('Launch'))
  expect(screen.queryByLabelText('Quick rename Review')).toBeNull()
  const input = screen.getByPlaceholderText('Task name')
  fireEvent.change(input, { target: { value: 'Ship' } })
  fireEvent.submit(input)
  expect(store.getState().tasks.find(task => task.title === 'Ship')?.listId).toBe(list.id)
  expect(screen.getByLabelText('Quick rename Ship')).toBeTruthy()
})

it('cancels a quick edit and commits the next title', () => {
  const { store } = fixture()
  click('Quick rename Review')
  fill('Quick title for Review', 'Discard')
  fireEvent.keyDown(screen.getByLabelText('Quick title for Review'), { key: 'Escape' })
  click('Quick rename Review')
  expect(screen.getByDisplayValue('Review')).toBeTruthy()
  fill('Quick title for Review', 'Publish')
  click('Save quick title')
  expect(store.getState().tasks[0].title).toBe('Publish')
})

it('moves a task to a custom board stage without changing completion status', () => {
  const { store } = fixture()
  click('Board')
  click('New workflow')
  fill('Workflow name', 'Publishing')
  click('Create workflow')
  fill('Column name', 'In review')
  click('Add column')
  const field = store.getState().customFields?.[0]
  if (!field?.options?.[0]) {throw new Error('Missing workflow column')}
  fill('Move Review to column', field.options[0].id)
  const task = store.getState().tasks[0]
  expect(task.customFieldValues?.[field.id]).toBe(field.options[0].id)
  expect(task.status).toBe('todo')
})

it('navigates calendar months across years and changes only the dropped due date', () => {
  const { store } = fixture(true)
  click('Calendar')
  click('Next month')
  expect(screen.getByDisplayValue('2027-01')).toBeTruthy()
  click('Previous month')
  const drag = new Map<string, string>()
  const dataTransfer = {
    setData: (type: string, id: string) => drag.set(type, id),
    getData: (type: string) => drag.get(type),
  }
  fireEvent.dragStart(screen.getByLabelText('2026-12-28 calendar task Review'), { dataTransfer })
  fireEvent.drop(screen.getByLabelText('2026-12-31'), { dataTransfer })
  expect(store.getState().tasks[0].dueDate).toBe('2026-12-31')
})

it('changes timeline periods without changing the task', () => {
  const { store } = fixture(true)
  click('Timeline')
  click('Week')
  expect(screen.getByText('2026-12-28 to 2027-01-03')).toBeTruthy()
  click('Month')
  click('Next period')
  expect(screen.getByText('2027-01-01 to 2027-01-31')).toBeTruthy()
  click('Year')
  expect(screen.getByText('2027-01-01 to 2027-12-31')).toBeTruthy()
  click('Fit')
  expect(store.getState().tasks[0].dueDate).toBe('2026-12-28')
})

it('saves the theme separately from workspace data', () => {
  const key = 'workspace-app.theme'
  try {
    fixture()
    click('Dark mode')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem(key)).toBe('dark')
    click('Dark mode')
    expect(document.documentElement.dataset.theme).toBe('light')
  } finally {
    localStorage.removeItem(key)
  }
})

it('reapplies a saved view from the toolbar and removes just the status filter', () => {
  fixture()
  fireEvent.keyDown(document.body, { key: 'F', shiftKey: true })
  fill('Filter by status', 'doing')
  fill('Filter by priority', 'high')
  fill('Saved view name', 'Urgent work')
  fireEvent.keyDown(screen.getByLabelText('Saved view name'), { key: 'Enter' })
  click('Clear task filters')
  click('Hide task filters')
  fill('Quick access to saved views and filters', 'view:Urgent work')
  click('Remove status filter')
  expect(screen.getByLabelText('Filter by status')).toHaveProperty('value', 'all')
  expect(screen.getByLabelText('Filter by priority')).toHaveProperty('value', 'high')
})

it('saves a description with Ctrl+Enter and discards a later draft', () => {
  const { store } = fixture()
  click('Open details for Review')
  fill('Description for Review', 'First')
  fireEvent.keyDown(screen.getByLabelText('Description for Review'), { key: 'Enter', ctrlKey: true })
  expect(store.getState().tasks[0].description).toBe('First')
  fill('Description for Review', 'Second')
  click('Discard description changes for Review')
  expect(screen.getByLabelText('Description for Review')).toHaveProperty('value', 'First')
})

it('renames from a board context menu and dismisses the row menu outside', () => {
  const { store } = fixture()
  click('Task actions for Review')
  fireEvent.scroll(document)
  expect(screen.getByRole('group', { name: 'Actions for Review' })).toBeTruthy()
  fireEvent.pointerDown(document.body)
  expect(screen.queryByRole('group', { name: 'Actions for Review' })).toBeNull()
  click('Board')
  fireEvent.contextMenu(screen.getByLabelText('Open details for Review'), { clientX: 230, clientY: 400 })
  click('Rename')
  fill('Quick title for Review', 'Reviewed')
  click('Save quick title')
  expect(store.getState().tasks[0].title).toBe('Reviewed')
})

it('shows the same chosen color in the tree and project heading and restores the default', async () => {
  fixture()
  const tree = document.querySelector('.tree-node .project-dot')
  const previous = tree?.getAttribute('style')
  expect(screen.queryByLabelText('Name for Studio')).toBeNull()
  await openProjectManagement('Studio')
  click('Rose')
  expect(tree?.getAttribute('style')).toContain('rgb(228, 89, 134)')
  expect(document.querySelector('.project-headline .project-dot')?.getAttribute('style')).toBe(tree?.getAttribute('style'))
  click('Reset color')
  expect(tree?.getAttribute('style')).toBe(previous)
})

it('loads project controls on first expansion and retains drafts when folded', async () => {
  fixture()
  const summary = screen.getByText('Project management')
  expect(screen.queryByLabelText('Name for Studio')).toBeNull()
  fireEvent.click(summary)
  const name = await screen.findByLabelText('Name for Studio')
  fireEvent.change(name, { target: { value: 'Unfinished name' } })
  fireEvent.click(summary)
  fireEvent.click(summary)
  expect(screen.getByLabelText('Name for Studio')).toHaveProperty('value', 'Unfinished name')
})

it('edits task properties from either inspector without disturbing the row or card', () => {
  const { store } = fixture()
  click('Open details for Review')
  expect(screen.queryByLabelText('Save title for Review')).toBeNull()
  fill('Status in details for Review', 'doing')
  expect(screen.getByLabelText('Status for Review')).toHaveProperty('value', 'doing')
  click('Board')
  fill('Priority in details for Review', 'high')
  fill('Due date in details for Review', '2026-12-31')
  expect(store.getState().tasks[0]).toMatchObject({ status: 'doing', priority: 'high', dueDate: '2026-12-31' })
  expect(screen.getByLabelText('Priority for Review')).toHaveProperty('value', 'high')
  expect(screen.queryByLabelText('Due date for Review')).toBeNull()
})

it('keeps separate drafts when navigating between a parent and its subtasks', () => {
  fixture()
  click('Open details for Review')
  fill('Description for Review', 'Unfinished review')
  fill('Subtask title for Review', 'Follow up')
  click('Add subtask to Review')
  click('Open subtask Follow up')
  fill('Title for Follow up', 'Call tomorrow')
  click('Open parent task Review')
  expect(screen.getByLabelText('Description for Review')).toHaveProperty('value', 'Unfinished review')
  click('Open subtask Follow up')
  expect(screen.getByLabelText('Title for Follow up')).toHaveProperty('value', 'Call tomorrow')
})

it('edits status, priority and both dates in one list row without opening details', () => {
  const { store } = fixture()
  fill('Status for Review', 'doing')
  fill('Priority for Review', 'high')
  fill('Start date for Review', '2026-12-29')
  fill('Due date for Review', '2026-12-31')
  expect(store.getState().tasks[0]).toMatchObject({
    status: 'doing', priority: 'high', startDate: '2026-12-29', dueDate: '2026-12-31',
  })
  expect(screen.queryByRole('complementary', { name: 'Task details' })).toBeNull()
  fill('Due date for Review', '')
  expect(store.getState().tasks[0]?.dueDate).toBeUndefined()
})

it('returns focus to the inline scheduler when dismissed', () => {
  fixture()
  click('Timeline')
  click('Change due date for Review, No due date')
  fireEvent.keyDown(screen.getByLabelText('Schedule Review'), { key: 'Escape' })
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Change due date for Review, No due date' }))
})

it.each(['Calendar', 'Timeline'])('schedules undated work directly in %s', view => {
  const { store } = fixture()
  click(view)
  click('Change due date for Review, No due date')
  fill('Schedule Review', '2026-12-30')
  expect(store.getState().tasks[0]?.dueDate).toBeUndefined()
  click('Apply')
  expect(store.getState().tasks[0]?.dueDate).toBe('2026-12-30')
  expect(screen.queryByLabelText('Schedule Review')).toBeNull()
})

it('keeps example rules paused and lets the user start with linked goals', () => {
  const { store } = fixture()
  click('Workspace settings')
  click('Automations')
  click('Prioritize new tasks')
  expect(store.getState().automations ?? []).toHaveLength(0)
  expect(screen.getByLabelText('New automation enabled')).toHaveProperty('checked', false)
  click('Add automation')
  expect(store.getState().automations?.[0]).toMatchObject({
    trigger: { kind: 'task.created' }, enabled: false, actions: [{ kind: 'priority.set', priority: 'high' }],
  })
  click('Close settings')
  click('Track linked tasks')
  expect(screen.getByLabelText('New Goal target type')).toHaveProperty('value', 'linkedTasks')
  fill('New Goal name', 'Release')
  click('Add Goal')
  expect(store.getState().goals?.[0]?.targetType).toBe('linkedTasks')
})

it('offers exactly the same four views on desktop and mobile without alternate modes', () => {
  fixture()
  const toolbar = screen.getByRole('group', { name: 'Task views' })
  const labels = ['List', 'Board', 'Calendar', 'Timeline']
  expect(Array.from(toolbar.querySelectorAll('button'), button => button.textContent)).toEqual(labels)
  const picker = screen.getByLabelText<HTMLSelectElement>('Task view')
  expect(Array.from(picker.options, option => option.text)).toEqual(labels)
  for (const name of labels) {
    click(name)
    expect(picker.value).toBe(name.toLowerCase())
  }
})

it('keeps empty checklist and subtask editors folded and preserves pending text', () => {
  fixture()
  click('Open details for Review')
  for (const label of ['Checklist item for Review', 'Subtask title for Review']) {
    const input = screen.getByLabelText(label)
    const group = input.closest('details')
    expect(group?.open).toBe(false)
    const summary = group!.querySelector('summary')!
    fireEvent.click(summary)
    expect(group?.open).toBe(true)
    fill(label, 'Draft')
    fireEvent.click(summary)
    fireEvent.click(summary)
    expect(input).toHaveProperty('value', 'Draft')
  }
})
