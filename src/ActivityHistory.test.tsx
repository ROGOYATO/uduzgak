/** @vitest-environment jsdom */
import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { ActivityHistory } from './ActivityHistory'
import type { TaskActivityEntry } from './domain/task-activity'

it('pages newest first and searches older activity without losing the event filter', () => {
  const entries = Array.from({ length: 101 }, (_, index): TaskActivityEntry => ({
    sequence: index + 1,
    taskId: String(index),
    taskTitle: `Review ${index}`,
    occurredAt: '2026-12-28T00:01:00.000Z',
    event: index === 0 ? { kind: 'task.deleted' } : { kind: 'task.archived' },
  }))
  render(<ActivityHistory entries={entries} />)
  fireEvent.click(screen.getByRole('button', { name: 'Show activity history (101)' }))
  const pane = within(screen.getByRole('dialog', { name: 'Activity history' }))
  expect(pane.getAllByRole('listitem')).toHaveLength(100)
  expect(pane.getAllByRole('listitem')[0].textContent).toContain('Review 100')
  fireEvent.click(pane.getByLabelText('Next page'))
  expect(pane.getAllByRole('listitem')).toHaveLength(1)
  fireEvent.change(pane.getByLabelText('Activity type'), { target: { value: 'Archived' } })
  expect(pane.getAllByRole('listitem')).toHaveLength(100)
  fireEvent.change(pane.getByLabelText('Search activity'), { target: { value: 'review 0' } })
  expect(pane.getByText('No matching changes')).toBeTruthy()
  fireEvent.change(pane.getByLabelText('Activity type'), { target: { value: '' } })
  expect(pane.getByText('Deleted “Review 0”')).toBeTruthy()
})
