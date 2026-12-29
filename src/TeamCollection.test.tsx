/** @vitest-environment jsdom */
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { TeamCollection } from './TeamCollection'

afterEach(() => {vi.unstubAllGlobals()})

it('shows the new status during a slow save and restores the original on rejection', async () => {
  const session = { name: 'Design', author: 'Ada', token: 'example', id: '1' }
  interface Gate { finish?: (response: Response) => void }
  const gate: Gate = {}
  const delayed = new Promise<Response>(resolve => {gate.finish = resolve})
  const request = vi.fn((_url: string, init: RequestInit) =>
    init.method === 'POST' ? delayed : Promise.resolve(Response.json([{ id: 1, title: 'Draw', done: 0 }])))
  vi.stubGlobal('fetch', request)
  render(<TeamCollection session={session} view="tasks" />)
  const checkbox = await screen.findByRole('checkbox', { name: 'Draw' })
  fireEvent.click(checkbox)
  expect(checkbox).toHaveProperty('checked', true)
  expect(checkbox).toHaveProperty('disabled', true)
  gate.finish?.(new Response('', { status: 401 }))
  expect((await screen.findByRole('alert')).textContent).toContain('team key')
  expect(checkbox).toHaveProperty('checked', false)
  expect(checkbox).toHaveProperty('disabled', false)
})
