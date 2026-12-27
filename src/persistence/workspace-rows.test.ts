import { expect, it, vi } from 'vitest'
import { readRows, updateRows } from './workspace-rows'

it('writes only the edited task in a large immutable collection and accounts for UTF-8 bytes', () => {
  const before = Array.from({ length: 50_000 }, (_, i) => ({ title: String(i) }))
  const after = before.slice()
  after[123] = { title: 'Ş🧭' }
  const store = { put: vi.fn(), delete: vi.fn() }
  expect(updateRows(store, before, after)).toBe(3)
  expect(store.put).toHaveBeenCalledExactlyOnceWith([123, JSON.stringify(after[123])], [123])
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

it('round trips a full page, a loose tail and a later edit with exact UTF-8 size', () => {
  const project = { id: 'p', name: 'Launch', createdAt: '2026-10-19T08:00:00.000Z' }
  const tasks = Array.from({ length: 129 }, (_, i) => ({
    id: String(i), projectId: project.id, title: 'Review', status: 'todo', priority: 'normal', createdAt: project.createdAt,
  }))
  const store = { put: vi.fn(), delete: vi.fn() }
  const bytes = updateRows(store, [], tasks)
  expect(store.put).toHaveBeenCalledTimes(2)
  const edited = tasks.slice()
  edited[7] = { ...tasks[7], title: 'Ölçüm 🧭' }
  const delta = updateRows(store, tasks, edited)
  const rows: Array<unknown> = store.put.mock.calls.map(([value]: Array<unknown>) => value)
  const workspace = { projects: [project], tasks: [] }
  const header = JSON.stringify({ document: { version: 1, workspace }, tasks: tasks.length, activity: 0 })
  const saved = readRows(header, rows, [])
  expect(saved?.workspace.tasks).toEqual(edited)
  expect(saved?.rowBytes).toBe(bytes + delta)
  expect(saved?.bytes).toBe(new Blob([JSON.stringify({ version: 1, workspace: { ...workspace, tasks: edited } })]).size)
  expect(() => readRows(header, [...rows, rows[2]], [])).toThrow()
  expect(() => readRows(header, [...rows, [129, '{}']], [])).toThrow()
})
