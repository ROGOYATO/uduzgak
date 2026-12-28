/** @vitest-environment jsdom */
import { openProjectManagement } from './openProjectManagement.test-helper'
import { openTaskDetails, openTaskActions } from './openTaskDetails.test-helper'
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { createWorkspaceCommands } from './application/workspace-commands'
import { createWorkspaceStore } from './application/workspace-store'
import { WorkspaceRoot } from './WorkspaceRoot'

function fixture(withSecondTask = false) {
  const data = new Map<string, string>()
  let rejectWrites = false
  let id = 0
  const store = createWorkspaceStore({
    getItem: key => data.get(key) ?? null,
    setItem(key, value) {
      if (rejectWrites) {throw new Error('Storage unavailable')}
      data.set(key, value)
    },
  })
  const commands = createWorkspaceCommands(store, {
    nextId: () => String(++id),
    now: () => '2026-10-26T00:00:00.000Z',
  })
  const project = commands.addProject('Project')
  const task = commands.addTask(project.id, 'Original')
  if (withSecondTask) {commands.addTask(project.id, 'Second task')}
  render(<WorkspaceRoot store={store} commands={commands} />)
  return { store, task, setFailure: (failure: boolean) => {rejectWrites = failure} }
}

function click(name: string) {
  fireEvent.click(screen.getByRole('button', { name, exact: true }))
}

function input(name: string, value: string) {
  const element = screen.getByLabelText(name)
  fireEvent.change(element, { target: { value } })
  return element
}

it('retains Task and Project drafts on rejection and accepts a deliberate retry', () => {
  const { store, task, setFailure } = fixture(true)
  expect(screen.queryByRole('complementary', { name: 'Task details' })).toBeNull()
  openTaskDetails('Original')
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Task details: Original' }))
  setFailure(true)
  input('Title for Original', 'Changed')
  input('Description for Original', 'Pending notes')
  openTaskDetails('Second task')
  expect(screen.queryByLabelText('Title for Original')).toBeNull()
  expect(screen.getByLabelText('Title for Second task')).toHaveProperty('value', 'Second task')
  click('Close task details')
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Open details for Second task' }))
  expect(screen.queryByRole('complementary', { name: 'Task details' })).toBeNull()
  openTaskDetails('Original')
  input('Task view', 'timeline')
  input('Task view', 'list')
  const title = screen.getByLabelText('Title for Original')
  expect(title).toHaveProperty('value', 'Changed')
  click('Save title for Original')
  expect(title).toHaveProperty('value', 'Changed')
  expect(store.getState().tasks.find(item => item.id === task.id)?.title).toBe('Original')
  expect(screen.getByRole('alert').textContent).toContain('Storage unavailable')

  fireEvent.click(screen.getByText('New project'))
  const project = input('Project name', 'Second project')
  click('Add project')
  expect(project).toHaveProperty('value', 'Second project')
  expect(store.getState().projects).toHaveLength(1)

  setFailure(false)
  click('Save title for Original')
  click('Add project')
  expect(store.getState().tasks.find(item => item.id === task.id)?.title).toBe('Changed')
  expect(screen.getByLabelText('Description for Changed')).toHaveProperty('value', 'Pending notes')
  click('Save description for Changed')
  expect(store.getState().tasks.find(item => item.id === task.id)?.description).toBe('Pending notes')
  expect(store.getState().projects.map(item => item.name)).toEqual(['Project', 'Second project'])
  expect(project).toHaveProperty('value', '')
  expect(screen.queryByRole('alert')).toBeNull()

  openTaskDetails('Second task')
  openTaskActions('Second task')
  setFailure(true)
  click('Archive task Second task')
  expect(screen.getByRole('button', { name: 'Task actions for Second task' }).getAttribute('aria-expanded')).toBe('true')
  expect(screen.getByRole('heading', { name: 'Task details: Second task' })).toBeTruthy()
  expect(store.getState().tasks.find(item => item.title === 'Second task')?.archivedAt).toBeUndefined()
  setFailure(false)
  click('Archive task Second task')
  expect(screen.queryByRole('complementary', { name: 'Task details' })).toBeNull()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Open details for Changed' }))
  expect(store.getState().tasks.find(item => item.title === 'Second task')?.archivedAt).toBeDefined()
}, 15_000)

it('retains visible bulk selection until a successful commit', () => {
  const { store, setFailure } = fixture()
  fireEvent.click(screen.getByLabelText('Select all visible tasks'))
  click('Show task filters')
  click('Hide task filters')
  input('Bulk status', 'done')
  setFailure(true)
  click('Apply bulk status')
  expect(store.getState().tasks[0].status).toBe('todo')
  expect(screen.getByLabelText('Select all visible tasks')).toHaveProperty('checked', true)
  expect(screen.getByRole('alert').textContent).toContain('Storage unavailable')
  setFailure(false)
  click('Apply bulk status')
  expect(store.getState().tasks[0].status).toBe('done')
  expect(screen.getByLabelText('Select all visible tasks')).toHaveProperty('checked', false)
  expect(screen.queryByRole('alert')).toBeNull()
})

it('keeps checklist and tracked-time drafts across view changes and rejected writes', () => {
  const { store, task, setFailure } = fixture()
  openTaskDetails('Original')
  const checklistDraft = 'Checklist item for Original'
  const minutesDraft = 'Add tracked minutes for Original'
  input(checklistDraft, 'Review')
  input(minutesDraft, '15')
  input('Task view', 'board')
  input('Task view', 'list')
  setFailure(true)
  click('Add checklist item to Original')
  click('Add tracked time for Original')
  expect(screen.getByLabelText(checklistDraft)).toHaveProperty('value', 'Review')
  expect(screen.getByLabelText(minutesDraft)).toHaveProperty('value', '15')
  expect(store.getState().tasks.find(item => item.id === task.id)?.checklist).toBeUndefined()
  expect(store.getState().tasks.find(item => item.id === task.id)?.timeEntries).toBeUndefined()
  setFailure(false)
  click('Add checklist item to Original')
  click('Add tracked time for Original')
  expect(screen.getByLabelText(checklistDraft)).toHaveProperty('value', '')
  expect(screen.getByLabelText(minutesDraft)).toHaveProperty('value', '')
  expect(store.getState().tasks.find(item => item.id === task.id)?.checklist?.[0]?.text).toBe('Review')
  expect(store.getState().tasks.find(item => item.id === task.id)?.timeEntries?.[0]?.durationMs).toBe(900_000)
})

it('preserves hierarchy drafts on rejection and never submits a deleted list ID', async () => {
  const { store, setFailure } = fixture()
  await openProjectManagement('Project')
  input('List name for Project', 'Research')
  click('Add list to Project')
  const list = store.getState().lists?.[0]
  expect(list?.name).toBe('Research')
  if (!list) {throw new Error('Expected created list')}
  input('Name for Project', 'Renamed')
  input('Description for Project', 'Project notes')
  const renameList = screen.getByLabelText('Rename list Research')
  fireEvent.click(renameList)
  input('Name for list Research', 'Reviewed')
  input('Task title for Project', 'New task')
  input('List for new task in Project', list.id)
  openTaskDetails('Original')
  input('Subtask title for Original', 'Child')

  setFailure(true)
  click('Save project name for Project')
  click('Save project description for Project')
  click('Save list name for Research')
  click('Add task')
  click('Add subtask to Original')
  expect(screen.getByLabelText('Name for Project')).toHaveProperty('value', 'Renamed')
  expect(screen.getByLabelText('Description for Project')).toHaveProperty('value', 'Project notes')
  expect(renameList.closest('details')?.open).toBe(true)
  expect(screen.getByLabelText('Name for list Research')).toHaveProperty('value', 'Reviewed')
  expect(screen.getByLabelText('Task title for Project')).toHaveProperty('value', 'New task')
  expect(screen.getByLabelText('Subtask title for Original')).toHaveProperty('value', 'Child')
  expect(store.getState().projects[0].name).toBe('Project')
  expect(store.getState().projects[0].description).toBeUndefined()
  expect(store.getState().lists?.[0].name).toBe('Research')
  expect(store.getState().tasks).toHaveLength(1)

  setFailure(false)
  click('Save project name for Project')
  click('Save project description for Renamed')
  click('Save list name for Research')
  click('Add subtask to Original')
  expect(store.getState().projects[0]).toMatchObject({ name: 'Renamed', description: 'Project notes' })
  expect(renameList.closest('details')?.open).toBe(false)
  expect(store.getState().lists?.[0].name).toBe('Reviewed')
  expect(store.getState().tasks.find(task => task.title === 'Child')?.parentTaskId).toBe(store.getState().tasks[0].id)
  click('Delete list Reviewed')
  click('Add task')
  expect(store.getState().tasks.find(task => task.title === 'New task')).toMatchObject({ title: 'New task' })
  expect(store.getState().tasks.find(task => task.title === 'New task')?.listId).toBeUndefined()
  expect(screen.getByLabelText('Task title for Renamed')).toHaveProperty('value', '')
  expect(screen.queryByRole('alert')).toBeNull()
}, 15_000)

it('keeps independent metadata drafts when writes fail and resets only successful edits', () => {
  const { store, setFailure } = fixture()
  click('Workspace settings')
  click('Tags')
  input('Tag name', 'Safety')
  click('Add tag')
  click('People')
  input('Person name', 'Ada')
  click('Add person')
  click('Custom fields')
  input('Custom field name', 'Phase')
  input('Custom field type', 'select')
  click('Add custom field')

  click('Tags')
  fireEvent.click(screen.getByLabelText('Rename tag Safety'))
  const tag = input('Name for tag Safety', 'Review')
  click('People')
  fireEvent.click(screen.getByLabelText('Rename person Ada'))
  const person = input('Name for person Ada', 'Grace')
  click('Custom fields')
  fireEvent.click(screen.getByLabelText('Edit custom field Phase'))
  const option = input('Option name for custom field Phase', 'Draft')
  const type = input('Type for custom field Phase', 'number')
  setFailure(true)
  click('Tags')
  click('Save tag name for Safety')
  click('Custom fields')
  click('Add option to Phase')
  click('Change type for Phase and clear Task values')
  expect(tag).toHaveProperty('value', 'Review')
  expect(person).toHaveProperty('value', 'Grace')
  expect(option).toHaveProperty('value', 'Draft')
  expect(type).toHaveProperty('value', 'number')
  expect(store.getState().tags?.[0].name).toBe('Safety')
  expect(store.getState().customFields?.[0]).toMatchObject({ type: 'select', options: [] })
  expect(screen.getByRole('alert').textContent).toContain('Storage unavailable')

  setFailure(false)
  click('Tags')
  click('Save tag name for Safety')
  click('Custom fields')
  click('Add option to Phase')
  expect(screen.getByLabelText('Name for tag Review')).toHaveProperty('value', 'Review')
  expect(person).toHaveProperty('value', 'Grace')
  expect(option).toHaveProperty('value', '')
  expect(store.getState().customFields?.[0].options?.[0].name).toBe('Draft')
  input('Name for option Draft in custom field Phase', 'Pending')
  click('Change type for Phase and clear Task values')
  expect(store.getState().customFields?.[0].type).toBe('number')
  expect(screen.queryByLabelText('Name for option Draft in custom field Phase')).toBeNull()
  input('Type for custom field Phase', 'select')
  click('Change type for Phase and clear Task values')
  expect(screen.getByLabelText('Option name for custom field Phase')).toHaveProperty('value', '')
  click('People')
  click('Save person name for Ada')
  expect(store.getState().people?.[0].name).toBe('Grace')
  expect(screen.queryByRole('alert')).toBeNull()
})

it('reports a rejected rule inside settings and allows the draft to be retried', () => {
  const { store, setFailure } = fixture()
  click('Workspace settings')
  click('Automations')
  click('New rule')
  const name = input('New automation name', 'Triage')
  setFailure(true)
  click('Add automation')
  const dialog = screen.getByRole('dialog', { name: 'Workspace settings' })
  expect(dialog.contains(screen.getByRole('alert'))).toBe(true)
  expect(name).toHaveProperty('value', 'Triage')
  expect(store.getState().automations ?? []).toHaveLength(0)
  setFailure(false)
  click('Add automation')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(store.getState().automations?.[0].name).toBe('Triage')
})
