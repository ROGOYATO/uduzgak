/** @vitest-environment jsdom */
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { createWorkspaceCommands } from './application/workspace-commands'
import { createWorkspaceStore } from './application/workspace-store'
import { WorkspaceRoot } from './WorkspaceRoot'

function fixture() {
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
  commands.addTask(project.id, 'Review')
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
