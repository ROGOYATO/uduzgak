/** @vitest-environment jsdom */
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { App } from './App'
import { createTask } from './domain/task'
import { createProject } from './domain/project'

it.each([
  ['list', 'Task list page'],
  ['board', 'Board page'],
])('searches all tasks and limits bulk edits to the current %s page', (mode, label) => {
  const now = '2026-12-15T00:00:00.000Z'
  const project = createProject({ id: 'demo', name: 'Release', now })
  const tasks = Array.from({ length: 101 }, (_, i) =>
    createTask({ id: String(i), title: `Review ${i}`, projectId: project.id, now }))
  const apply = vi.fn()
  render(<App state={{ projects: [project], tasks }} onChangeTasksStatus={apply} />)
  if (mode === 'board') {
    fireEvent.change(screen.getByLabelText('Task view'), { target: { value: mode } })
  }
  expect(screen.getAllByLabelText(/^Select task Review/)).toHaveLength(100)
  const search = screen.getByLabelText('Search tasks')
  fireEvent.change(search, { target: { value: 'Review 100' } })
  expect(screen.getByLabelText('Select task Review 100')).toBeTruthy()
  fireEvent.change(search, { target: { value: '' } })
  fireEvent.click(screen.getByLabelText('Select all visible tasks'))
  fireEvent.change(screen.getByLabelText(label), { target: { value: '2' } })
  fireEvent.click(screen.getByLabelText('Select all visible tasks'))
  fireEvent.click(screen.getByRole('button', { name: 'Apply bulk status' }))
  expect(apply).toHaveBeenCalledWith(['100'], 'todo')
})
