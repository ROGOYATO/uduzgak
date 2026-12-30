/** @vitest-environment jsdom */
import { render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import userEvent from '@testing-library/user-event'
import { createWorkspaceCommands } from './application/workspace-commands'
import { createWorkspaceStore } from './application/workspace-store'
import { MemoryStore } from './MemoryStore.test-helper'
import { WorkspaceRoot } from './WorkspaceRoot'

it('exposes named navigation with real local targets for task and workspace sections', () => {
  const values = new Map<string, string>()
  const store = createWorkspaceStore({
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => {values.set(key, value)},
  })
  let id = 0
  const commands = createWorkspaceCommands(store, {
    nextId: () => String(++id),
    now: () => '2026-10-26T00:00:00.000Z',
  })
  render(<WorkspaceRoot store={store} commands={commands} />)
  const nav = within(screen.getByRole('navigation', { name: 'Workspace sections' }))
  for (const [name, path] of [['Join team', 'team'], ['Root folder', 'pages']]) {
    expect(nav.getByRole('link', { name }).getAttribute('href')).toBe('#workspace-' + path)
  }
  expect(screen.getByRole('link', { name: 'Tasks' }).getAttribute('href')).toBe('#workspace-content')
  expect(nav.getByRole('navigation', { name: 'Folder tree' })).toBeTruthy()
  expect(nav.queryByRole('link', { name: /^(Files|Personal)$/ })).toBeNull()
  expect(nav.queryByRole('button', { name: 'All tasks' })).toBeNull()
  expect(nav.getByRole('button', { name: 'Workspace settings' })).toBeTruthy()
  expect(nav.queryByRole('link', { name: /Dashboard|Goals|Rules|Automations/ })).toBeNull()
  expect(nav.queryByRole('link', { name: 'Data & sync' })).toBeNull()
})


it('selects projects through the area-grouped tree and keeps the compact picker in sync', async () => {
  const values = new Map<string, string>()
  const store = createWorkspaceStore({
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => {values.set(key, value)},
  })
  let id = 0
  const commands = createWorkspaceCommands(store, {
    nextId: () => String(++id),
    now: () => '2026-10-26T00:00:00.000Z',
  })
  const area = commands.addArea('Engineering')
  const project = commands.addProject('Robotics')
  commands.changeProjectArea(project.id, area.id)
  commands.addTask(project.id, 'Calibrate')
  const other = commands.addProject('Research')
  commands.addTask(other.id, 'Survey')
  const user = userEvent.setup()
  render(<WorkspaceRoot store={store} commands={commands} />)
  const tree = within(screen.getByRole('navigation', { name: 'Folder tree' }))
  expect(tree.getByRole('heading', { name: 'Engineering' })).toBeTruthy()
  await user.click(tree.getByRole('button', { name: /^Robotics/ }))
  expect(tree.getByRole('button', { name: /^Robotics/ }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByLabelText<HTMLSelectElement>('View project').value).toBe(project.id)
  expect(screen.queryByRole('heading', { name: 'Research' })).toBeNull()
  const task = screen.getByRole('button', { name: 'Open details for Calibrate' })
  const management = document.getElementById(`project-management-${project.id}`)
  expect(management).not.toBeNull()
  expect(screen.getByRole('link', { name: 'Manage project' }).getAttribute('href')).toBe(`#project-management-${project.id}`)
  expect(task.compareDocumentPosition(management!)).toBe(Node.DOCUMENT_POSITION_PRECEDING)
  expect(task.compareDocumentPosition(screen.getByLabelText('Area name'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  await user.selectOptions(screen.getByLabelText('View project'), other.id)
  expect(tree.getByRole('button', { name: /^Research/ }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByRole('heading', { name: 'Research' })).toBeTruthy()
})

it('creates and finds documents and lists beside their project without selecting the parent too', async () => {
  const values = new Map<string, string>()
  const store = createWorkspaceStore({
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => {values.set(key, value)},
  })
  let id = 0
  const commands = createWorkspaceCommands(store, {
    nextId: () => String(++id),
    now: () => '2026-10-26T00:00:00.000Z',
  })
  const project = commands.addProject('Launch')
  const user = userEvent.setup()
  render(<WorkspaceRoot store={store} commands={commands} />)
  const sidebar = screen.getByRole('navigation', { name: 'Workspace sections' })
  const nav = within(sidebar)
  const parent = nav.getByRole('button', { name: /^Launch/ })
  await user.click(parent)
  for (const [type, name] of [['List', 'Milestones'], ['Document', 'Brief']]) {
    await user.click(nav.getByRole('button', { name: 'New item' }))
    const dialog = within(screen.getByRole('dialog', { name: 'New item' }))
    await user.click(dialog.getByRole('button', { name: type }))
    expect(dialog.getByLabelText('Location')).toHaveProperty('value', project.id)
    await user.type(dialog.getByRole('textbox'), name + '{Enter}')
  }
  await user.type(await screen.findByLabelText('Page content'), 'Antenna')
  expect(nav.getByRole('link', { name: 'Brief' }).getAttribute('aria-current')).toBe('page')
  expect(nav.getByRole('link', { name: 'Root folder' }).hasAttribute('aria-current')).toBe(false)
  expect(parent.getAttribute('aria-pressed')).toBe('false')
  expect(nav.getByRole('button', { name: /^Milestones/ }).getAttribute('aria-pressed')).toBe('false')
  await user.click(nav.getByRole('link', { name: 'Root folder' }))
  await user.type(await screen.findByLabelText('Search folders and items'), 'Antenna')
  const results = within(screen.getByRole('main', { name: 'Root folder' }))
  expect(results.getByRole('link', { name: 'Brief' })).toBeTruthy()
  expect(results.queryByRole('button', { name: 'Launch' })).toBeNull()
  await user.click(nav.getByRole('button', { name: /^Milestones/ }))
  expect(screen.getByLabelText('View list')).toHaveProperty('value', store.getState().lists?.[0].id)
})

it('confirms list removal from the sidebar and keeps the tasks in the selected project', async () => {
  const store = createWorkspaceStore(new MemoryStore())
  let id = 0
  const commands = createWorkspaceCommands(store, {
    nextId: () => String(++id), now: () => '2026-12-30T10:00:00.000Z',
  })
  const project = commands.addProject('Design')
  const list = commands.addTaskList(project.id, 'Sprint')
  const task = commands.addTask(project.id, 'Review')
  commands.changeTaskList(task.id, list.id)
  const user = userEvent.setup()
  render(<WorkspaceRoot store={store} commands={commands} />)
  const tree = within(screen.getByRole('navigation', { name: 'Folder tree' }))
  await user.click(tree.getByRole('button', { name: /^Design/ }))
  await user.click(tree.getByRole('button', { name: /^Sprint/ }))
  for (const choice of ['Cancel', 'Delete list']) {
    await user.click(tree.getByRole('button', { name: 'Actions for Sprint' }))
    const menu = within(screen.getByRole('dialog', { name: 'Actions for Sprint' }))
    await user.click(menu.getByRole('button', { name: 'Delete list' }))
    expect(store.getState().tasks[0].listId).toBe(list.id)
    await user.click(menu.getByRole('button', { name: choice }))
  }
  expect(tree.queryByRole('button', { name: /^Sprint/ })).toBeNull()
  expect(screen.getByLabelText('View project')).toHaveProperty('value', project.id)
  expect(screen.getByRole('button', { name: 'Open details for Review' })).toBeTruthy()
  expect(store.getState().tasks[0].listId).toBeUndefined()
})
