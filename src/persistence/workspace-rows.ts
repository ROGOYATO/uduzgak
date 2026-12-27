import { isRecord } from './raw-document'
import { parseWorkspace } from './workspace-storage'
import type { WorkspaceState } from '../domain/workspace'

export interface WorkspaceSnapshot {
  workspace: WorkspaceState
  rowBytes: number
  bytes: number
}

const encoder = new TextEncoder()
const byteLength = (json: string) => encoder.encode(json).length

// Numeric keys hold complete pages followed by individual tail rows.
// IndexedDB sorts array keys after numbers, so edits overlay the base in getAll order.
const rowsPerPage = 128

// Array separators are accounted for once across the entire collection.
function pagePayloadBytes(json: string, count: number) {
  return byteLength(json) - 2 - (count - 1)
}

export function updateRows(
  store: Pick<IDBObjectStore, 'put' | 'delete'>,
  before: ReadonlyArray<unknown>,
  after: ReadonlyArray<unknown>,
) {
  if (before === after) {return 0}
  let delta = Math.max(0, after.length - 1) - Math.max(0, before.length - 1)
  const tail = after.length - after.length % rowsPerPage
  const shrinking = after.length < before.length
  if (shrinking) {
    store.delete(IDBKeyRange.bound(tail, Infinity))
    store.delete(IDBKeyRange.lowerBound([tail]))
    for (let i = after.length; i < before.length; i++) {
      delta -= byteLength(JSON.stringify(before[i]))
    }
  }
  for (let first = 0; first < after.length; first += rowsPerPage) {
    const end = Math.min(first + rowsPerPage, after.length)
    const full = end <= tail
    let changes = 0
    for (let i = first; i < end; i++) {
      if (before[i] !== after[i]) {changes++}
    }
    const rebuild = end > before.length || changes >= rowsPerPage / 2 || (shrinking && changes > 0)
    if (full && rebuild) {
      if (first < before.length) {
        store.delete(IDBKeyRange.bound(first, end, false, true))
        store.delete(IDBKeyRange.bound([first], [end], false, true))
      }
      const page = JSON.stringify(after.slice(first, end))
      store.put(page, first)
      delta += pagePayloadBytes(page, rowsPerPage)
      const old = before.slice(first, end)
      if (old.length) {delta -= pagePayloadBytes(JSON.stringify(old), old.length)}
      continue
    }
    const rewriteTail = shrinking && !full
    if (!changes && !rewriteTail) {continue}
    for (let i = first; i < end; i++) {
      if (before[i] === after[i] && !rewriteTail) {continue}
      const json = JSON.stringify(after[i])
      if (full) {store.put([i, json], [i])}
      else {store.put(json, i)}
      delta += byteLength(json)
      if (i < before.length) {delta -= byteLength(JSON.stringify(before[i]))}
    }
  }
  return delta
}

export function writeRows(tx: IDBTransaction, workspace: WorkspaceState, previous?: WorkspaceSnapshot) {
  const { tasks, activity, ...fields } = workspace
  const rowBytes = (previous?.rowBytes ?? 0)
    + updateRows(tx.objectStore('tasks'), previous?.workspace.tasks ?? [], tasks)
    + updateRows(tx.objectStore('activity'), previous?.workspace.activity ?? [], activity ?? [])
  const document = { version: 1, workspace: { ...fields, tasks: [], activity: activity && [] } }
  const header = JSON.stringify({ document, tasks: tasks.length, activity: activity?.length ?? 0 })
  const snapshot = { workspace, rowBytes, bytes: byteLength(JSON.stringify(document)) + rowBytes }
  return { header, snapshot }
}

export function readRows(header: string | undefined, tasks: Array<unknown>, activity: Array<unknown>): WorkspaceSnapshot | undefined {
  if (header === undefined && !tasks.length && !activity.length) {return}
  const saved: unknown = JSON.parse(header ?? 'null')
  if (!isRecord(saved) || !isRecord(saved.document) || saved.document.version !== 1 ||
    !isRecord(saved.document.workspace)) {
    throw new Error('Incomplete workspace')
  }
  const fields = saved.document.workspace
  let rowBytes = 0
  function decode(rows: Array<unknown>) {
    const values: Array<unknown> = []
    let lastEdit = -1
    for (const record of rows) {
      if (typeof record === 'string' && lastEdit < 0) {
        const value: unknown = JSON.parse(record)
        if (Array.isArray(value)) {
          if (value.length !== rowsPerPage) {throw new Error('Invalid workspace page')}
          const page: Array<unknown> = value
          values.push(...page)
          rowBytes += pagePayloadBytes(record, rowsPerPage)
        } else {
          values.push(value)
          rowBytes += byteLength(record)
        }
        continue
      }
      if (!Array.isArray(record) || record.length !== 2 || typeof record[0] !== 'number' ||
        !Number.isInteger(record[0]) || record[0] <= lastEdit || record[0] >= values.length ||
        typeof record[1] !== 'string') {throw new Error('Invalid workspace edit')}
      lastEdit = record[0]
      rowBytes += byteLength(record[1]) - byteLength(JSON.stringify(values[lastEdit]))
      values[lastEdit] = JSON.parse(record[1])
    }
    rowBytes += Math.max(0, values.length - 1)
    return values
  }
  const headerBytes = byteLength(JSON.stringify(saved.document))
  const taskRows = decode(tasks)
  const history = decode(activity)
  if (taskRows.length !== saved.tasks || history.length !== saved.activity) {throw new Error('Incomplete workspace')}
  fields.tasks = taskRows
  if (fields.activity !== undefined || history.length) {fields.activity = history}
  const workspace = parseWorkspace(fields)
  return { workspace, rowBytes, bytes: headerBytes + rowBytes }
}
