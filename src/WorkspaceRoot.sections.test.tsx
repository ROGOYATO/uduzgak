/** @vitest-environment jsdom */
import { render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import userEvent from '@testing-library/user-event'
import { createWorkspaceCommands } from './application/workspace-commands'
import { createWorkspaceStore } from './application/workspace-store'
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
  expect(nav.getByRole('link', { name: 'Dashboard' }).getAttribute('href')).toBe('#workspace-dashboard')
  expect(screen.getByRole('link', { name: 'Tasks' }).getAttribute('href')).toBe('#workspace-content')
  expect(nav.getByRole('navigation', { name: 'Projects' })).toBeTruthy()
  expect(nav.getByRole('button', { name: 'Workspace settings' })).toBeTruthy()
  expect(nav.queryByRole('link', { name: /Goals|Rules|Automations/ })).toBeNull()
  const dashboard = within(screen.getByRole('region', { name: 'Dashboard' }))
  expect(dashboard.getByRole('link', { name: 'Goals' }).getAttribute('href')).toBe('#workspace-goals')
  expect(screen.getByRole('link', { name: 'Back to dashboard' }).getAttribute('href')).toBe('#workspace-dashboard')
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
  const tree = within(screen.getByRole('navigation', { name: 'Projects' }))
  expect(tree.getByRole('heading', { name: 'Engineering' })).toBeTruthy()
  await user.click(tree.getByRole('button', { name: /Robotics/ }))
  expect(tree.getByRole('button', { name: /Robotics/ }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByLabelText<HTMLSelectElement>('View project').value).toBe(project.id)
  expect(screen.queryByRole('heading', { name: 'Research' })).toBeNull()
  const task = screen.getByRole('button', { name: 'Open details for Calibrate' })
  const management = document.getElementById(`project-management-${project.id}`)
  expect(management).not.toBeNull()
  expect(screen.getByRole('link', { name: 'Manage project' }).getAttribute('href')).toBe(`#project-management-${project.id}`)
  expect(task.compareDocumentPosition(management!)).toBe(Node.DOCUMENT_POSITION_PRECEDING)
  expect(task.compareDocumentPosition(screen.getByLabelText('Area name'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  await user.selectOptions(screen.getByLabelText('View project'), other.id)
  expect(tree.getByRole('button', { name: /Research/ }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByRole('heading', { name: 'Research' })).toBeTruthy()
})
