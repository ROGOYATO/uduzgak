/** @vitest-environment jsdom */
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { App } from './App'
import { createTask } from './domain/task'
import { createProject } from './domain/project'
import { openTaskDetails } from './openTaskDetails.test-helper'

it('keeps a selected relationship target across pages and searches', () => {
  const now = '2026-12-15T00:00:00.000Z'
  const project = createProject({ id: 'demo', name: 'Release', now })
  const tasks = Array.from({ length: 205 }, (_, i) =>
    createTask({ id: String(i), title: i ? `Review ${i}` : 'Source', projectId: project.id, now }))
  const create = vi.fn()
  render(<App state={{ projects: [project], tasks }} onCreateTaskRelationship={create} />)
  fireEvent.change(screen.getByLabelText('Search tasks'), { target: { value: 'Source' } })
  openTaskDetails('Source')
  fireEvent.click(screen.getByText(/Relationships/, { selector: 'summary' }))
  const target = screen.getByLabelText<HTMLSelectElement>('Relationship target from Source')
  expect(target.options).toHaveLength(101)
  expect(screen.queryByText('Target: Source')).toBeNull()
  fireEvent.click(screen.getByText('Next', { selector: 'button' }))
  fireEvent.change(target, { target: { value: '150' } })
  const search = screen.getByLabelText('Search relationship targets for Source')
  fireEvent.change(search, { target: { value: 'REVIEW 204' } })
  expect(target.options).toHaveLength(3)
  expect(target.value).toBe('150')
  fireEvent.change(target, { target: { value: '204' } })
  fireEvent.change(search, { target: { value: '' } })
  fireEvent.click(screen.getByRole('button', { name: 'Add relationship from Source' }))
  expect(create).toHaveBeenCalledWith('blocks', '0', '204')
  expect(target.value).toBe('')
})
