/** @vitest-environment jsdom */
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { TaskPager } from './TaskPager'

it('jumps directly through large result sets without creating an option per page', () => {
  const change = vi.fn()
  const props = { page: 1, count: 50_000, pageCount: 500, label: 'Calendar page', onChange: change }
  const { rerender } = render(<TaskPager {...props} />)
  const input = screen.getByLabelText('Calendar page')
  expect(screen.queryByRole('option')).toBeNull()
  fireEvent.change(input, { target: { value: '501' } })
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(change).not.toHaveBeenCalled()
  fireEvent.keyDown(input, { key: 'Escape' })
  expect(input).toHaveProperty('value', '1')
  fireEvent.change(input, { target: { value: '500' } })
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(change).toHaveBeenCalledWith(500)
  rerender(<TaskPager {...props} page={500} />)
  expect(screen.getByLabelText('Next page')).toHaveProperty('disabled', true)
  fireEvent.change(screen.getByLabelText('Calendar page'), { target: { value: '37' } })
  fireEvent.click(screen.getByRole('button', { name: 'Go' }))
  expect(change).toHaveBeenLastCalledWith(37)
})
