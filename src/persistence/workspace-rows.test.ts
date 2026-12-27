import { expect, it, vi } from 'vitest'
import { readRows, updateRows } from './workspace-rows'

it('writes only the edited task in a large immutable collection and accounts for UTF-8 bytes', () => {
  const before = Array.from({ length: 50_000 }, (_, i) => ({ title: String(i) }))
  const after = before.slice()
  after[123] = { title: 'Ş🧭' }
  const store = { put: vi.fn(), delete: vi.fn() }
  expect(updateRows(store, before, after)).toBe(3)
  expect(store.put).toHaveBeenCalledExactlyOnceWith(JSON.stringify(after[123]), 123)
  expect(store.delete).not.toHaveBeenCalled()
})

it('preserves positional order and measures the reconstructed workspace including separators', () => {
  const project = { id: 'p', name: 'Design', createdAt: '2026-10-19T08:00:00.000Z' }
  const tasks = ['z', 'a'].map(id => ({
    id, projectId: 'p', title: 'Çizim ' + id, createdAt: project.createdAt, status: 'todo', priority: 'normal',
  }))
  const workspace = { projects: [project], tasks: [], activity: [] }
  const document = { version: 1, workspace }
  const header = JSON.stringify({ document, tasks: 2, activity: 0 })
  const rows = tasks.map(task => JSON.stringify(task))
  const result = readRows(header, rows, [])
  expect(result?.workspace.tasks).toEqual(tasks)
  expect(result?.bytes).toBe(new Blob([JSON.stringify({ version: 1, workspace: { ...workspace, tasks } })]).size)
  expect(() => readRows(header, rows.slice(1), [])).toThrow()
  expect(() => readRows(header, [rows[0], '{}'], [])).toThrow()
})
