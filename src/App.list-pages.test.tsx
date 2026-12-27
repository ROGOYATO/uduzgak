/** @vitest-environment jsdom */
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { App } from './App'
import { createTask } from './domain/task'
import { createProject } from './domain/project'

it.each([
  ['list', 'Task list page'],
  ['board', 'Board page'],
  ['table', 'Table page'],
  ['timeline', 'Timeline page'],
  ['calendar', 'Calendar page'],
  ['gantt', 'Gantt page'],
])('searches all tasks and limits bulk edits to the current %s page', (mode, label) => {
  const now = '2026-12-15T00:00:00.000Z'
  const project = createProject({ id: 'demo', name: 'Release', now })
  const tasks = Array.from({ length: 101 }, (_, i) =>
    createTask({ id: String(i), title: `Review ${i}`, projectId: project.id, now }))
  const apply = vi.fn()
  render(<App state={{ projects: [project], tasks }} onChangeTasksStatus={apply} />)
  if (mode !== 'list') {
    fireEvent.change(screen.getByLabelText('Task view'), { target: { value: mode } })
  }
  expect(screen.getAllByLabelText(/^Select task Review/)).toHaveLength(100)
  const search = screen.getByLabelText('Search tasks')
  fireEvent.change(search, { target: { value: 'Review 100' } })
  expect(screen.getByLabelText('Select task Review 100')).toBeTruthy()
  fireEvent.change(search, { target: { value: '' } })
  fireEvent.click(screen.getByLabelText('Select all visible tasks'))
  expect(screen.getByLabelText<HTMLButtonElement>('Previous page').disabled).toBe(true)
  fireEvent.click(screen.getByLabelText('Next page'))
  expect(screen.getByLabelText<HTMLSelectElement>(label).value).toBe('2')
  expect(screen.getByLabelText<HTMLButtonElement>('Next page').disabled).toBe(true)
  expect(screen.getByText('101 of 101')).toBeTruthy()
  fireEvent.click(screen.getByLabelText('Select all visible tasks'))
  fireEvent.click(screen.getByRole('button', { name: 'Apply bulk status' }))
  expect(apply).toHaveBeenCalledWith(['100'], 'todo')
})

it('limits calendar bulk edits to the focused month per project and visible undated tasks', () => {
  const now = '2026-12-15T00:00:00.000Z'
  const projects = ['Design', 'Launch'].map(name => createProject({ id: name, name, now }))
  const tasks = projects.flatMap(project => ['2026-12-14', '2027-01-02', undefined].map((dueDate, i) => {
    const id = project.id + i
    return { ...createTask({ id, title: id, projectId: project.id, now }), dueDate }
  }))
  const apply = vi.fn()
  render(<App state={{ projects, tasks }} onChangeTasksStatus={apply} />)
  fireEvent.change(screen.getByLabelText('Task view'), { target: { value: 'calendar' } })
  fireEvent.click(screen.getAllByLabelText('Next month')[0])
  expect(screen.queryByLabelText('Select task Design0')).toBeNull()
  fireEvent.click(screen.getByLabelText('Select all visible tasks'))
  fireEvent.click(screen.getByRole('button', { name: 'Apply bulk status' }))
  expect(apply).toHaveBeenCalledWith(['Design1', 'Design2', 'Launch0', 'Launch1', 'Launch2'], 'todo')
  fireEvent.click(screen.getAllByRole('button', { name: 'All months' })[0])
  fireEvent.click(screen.getByLabelText('Select all visible tasks'))
  fireEvent.click(screen.getByRole('button', { name: 'Apply bulk status' }))
  expect(apply).toHaveBeenLastCalledWith(tasks.map(task => task.id), 'todo')
})

it('keeps the page while drafting and resets it when a filter changes', () => {
  const now = '2026-12-15T00:00:00.000Z'
  const project = createProject({ id: 'demo', name: 'Release', now })
  const tasks = Array.from({ length: 101 }, (_, i) =>
    createTask({ id: String(i), title: `Review ${i}`, projectId: project.id, now }))
  render(<App state={{ projects: [project], tasks }} onCreateTask={vi.fn()} />)
  fireEvent.change(screen.getByLabelText('Task list page'), { target: { value: '2' } })
  const draft = screen.getByLabelText<HTMLInputElement>('Task title for Release')
  fireEvent.change(draft, { target: { value: 'Prepare release' } })
  expect(screen.getAllByLabelText(/^Select task Review/)).toHaveLength(1)
  const search = screen.getByLabelText('Search tasks')
  fireEvent.change(search, { target: { value: 'Review 42' } })
  expect(screen.getByLabelText('Select task Review 42')).toBeTruthy()
  expect(screen.getByText('0 of 101 tasks done')).toBeTruthy()
  fireEvent.change(search, { target: { value: '' } })
  expect(screen.getByLabelText<HTMLSelectElement>('Task list page').value).toBe('1')
  expect(draft.value).toBe('Prepare release')
})

it('retains Gantt dates and dependencies across pages, including the critical-only view', () => {
  const now = '2026-12-15T00:00:00.000Z'
  const project = createProject({ id: 'demo', name: 'Release', now })
  const tasks = Array.from({ length: 101 }, (_, i) => {
    const date = i === 100 ? '2026-12-31' : '2026-12-01'
    return { ...createTask({ id: String(i), title: `Review ${i}`, projectId: project.id, now }), startDate: date, dueDate: date }
  })
  const relationships = [{ id: 'link', type: 'blocks' as const, sourceTaskId: '0', targetTaskId: '100', createdAt: now }]
  render(<App state={{ projects: [project], tasks, relationships }} />)
  fireEvent.change(screen.getByLabelText('Task view'), { target: { value: 'gantt' } })
  fireEvent.click(screen.getByLabelText('Critical tasks only in Gantt overview'))
  expect(screen.getByLabelText('Gantt date range').textContent).toContain('2026-12-31')
  expect(screen.queryByLabelText('Select task Review 100')).toBeNull()
  fireEvent.click(screen.getByLabelText('Select visible critical Gantt tasks'))
  expect(screen.getByLabelText<HTMLInputElement>('Select task Review 0').checked).toBe(true)
  expect(screen.getByLabelText<HTMLInputElement>('Select task Review 1').checked).toBe(false)
  fireEvent.click(screen.getByLabelText('Next page'))
  expect(screen.getByLabelText('Gantt date range').textContent).toContain('2026-12-01')
  expect(screen.getByLabelText('Gantt dependencies for Release')).toBeTruthy()
  expect(screen.getAllByLabelText(/^Select task Review/)).toHaveLength(1)
})
