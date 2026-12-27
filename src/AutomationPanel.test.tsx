/** @vitest-environment jsdom */
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { AutomationPanel } from './AutomationPanel'
import { createAutomation } from './domain/automation'
import { createTag } from './domain/tag'

it('keeps drafts on collapse and requires a fresh choice if the selected tag disappears', () => {
  const rule = createAutomation({
    id: 'rule', name: 'Review', enabled: true, trigger: { kind: 'task.created' },
    conditions: [], actions: [],
  })
  const change = vi.fn()
  const panel = (ids: Array<string>) => (
    <AutomationPanel state={{ tasks: [], projects: [], automations: [rule],
      tags: ids.map(id => createTag({ id, name: id, now: '2026-12-01T00:00:00.000Z' })) }}
      onChangeAutomationConditions={change} onAddAutomation={vi.fn()} onRenameAutomation={vi.fn()}
      onChangeAutomationActions={vi.fn()} onDeleteAutomation={vi.fn()}
      onSetAutomationEnabled={vi.fn()} onChangeAutomationTrigger={vi.fn()} />
  )
  const { rerender } = render(panel(['Old', 'New']))
  const toggle = screen.getByLabelText('Toggle rule Review')
  fireEvent.click(toggle)
  fireEvent.change(screen.getByLabelText('Condition type for Review'), { target: { value: 'tag' } })
  fireEvent.click(toggle)
  fireEvent.click(toggle)
  const value = screen.getByLabelText<HTMLSelectElement>('Condition value for Review')
  expect(value.value).toBe('Old')
  rerender(panel(['New']))
  const add = screen.getByRole<HTMLButtonElement>('button', { name: 'Add condition to Review' })
  expect(value.value).toBe('')
  expect(add.disabled).toBe(true)
  fireEvent.change(value, { target: { value: 'New' } })
  fireEvent.click(add)
  expect(change).toHaveBeenCalledWith('rule', [{ kind: 'tag', tagId: 'New' }])
})
