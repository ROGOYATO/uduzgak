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

// The array positions are also the manual order. A move rewrites the shifted range.
export function updateRows(
  store: Pick<IDBObjectStore, 'put' | 'delete'>,
  before: ReadonlyArray<unknown>,
  after: ReadonlyArray<unknown>,
) {
  if (before === after) {return 0}
  let delta = Math.max(0, after.length - 1) - Math.max(0, before.length - 1)
  for (let i = 0; i < after.length; i++) {
    if (before[i] === after[i]) {continue}
    const json = JSON.stringify(after[i])
    store.put(json, i)
    delta += byteLength(json)
    if (i < before.length) {delta -= byteLength(JSON.stringify(before[i]))}
  }
  if (after.length < before.length) {
    store.delete(IDBKeyRange.lowerBound(after.length))
    for (let i = after.length; i < before.length; i++) {
      delta -= byteLength(JSON.stringify(before[i]))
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
    !isRecord(saved.document.workspace) || saved.tasks !== tasks.length || saved.activity !== activity.length) {
    throw new Error('Incomplete workspace')
  }
  const fields = saved.document.workspace
  let rowBytes = 0
  function decode(rows: Array<unknown>) {
    rowBytes += Math.max(0, rows.length - 1)
    const values: Array<unknown> = []
    for (const json of rows) {
      if (typeof json !== 'string') {throw new Error('Invalid workspace row')}
      rowBytes += byteLength(json)
      values.push(JSON.parse(json))
    }
    return values
  }
  const headerBytes = byteLength(JSON.stringify(saved.document))
  fields.tasks = decode(tasks)
  if (fields.activity !== undefined || activity.length) {fields.activity = decode(activity)}
  const workspace = parseWorkspace(fields)
  return { workspace, rowBytes, bytes: headerBytes + rowBytes }
}
