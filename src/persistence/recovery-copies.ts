import { isRecord } from './raw-document'
import { parseWorkspaceBackup } from './workspace-backup'

export const copyLimit = 3

interface CopyInfo {
  id: string
  exportedAt: string
  bytes: number
}

export interface RecoveryState {
  enabled: boolean
  copies: Array<CopyInfo>
}

export type RecoveryAction =
  | { type: 'read' }
  | { type: 'disable' }
  | { type: 'clear' }
  | { type: 'enable' | 'save'; contents: string }

const manifest = 'manifest'

function readManifest(value: unknown): RecoveryState {
  if (value === undefined) {return { enabled: false, copies: [] }}
  if (!isRecord(value) || typeof value.enabled !== 'boolean' || !Array.isArray(value.copies)) {
    throw new Error('Invalid recovery history')
  }
  const copies = value.copies.map((entry: unknown) => {
    if (!isRecord(entry) || typeof entry.id !== 'string' || entry.id === manifest ||
      typeof entry.exportedAt !== 'string' || typeof entry.bytes !== 'number') {
      throw new Error('Invalid recovery entry')
    }
    return { id: entry.id, exportedAt: entry.exportedAt, bytes: entry.bytes }
  })
  return { enabled: value.enabled, copies }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('uduzgak-local-recovery', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('backups')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
}

async function transaction<T>(key: string, mode: IDBTransactionMode, run: (store: IDBObjectStore, value: unknown) => T) {
  const db = await openDatabase()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction('backups', mode)
      const store = tx.objectStore('backups')
      const request = store.get(key)
      let result: T
      request.onsuccess = () => {
        try {
          result = run(store, request.result)
        } catch (error) {
          tx.abort()
          reject(error)
        }
      }
      tx.oncomplete = () => resolve(result)
      tx.onabort = () => reject(tx.error ?? new Error('Recovery transaction aborted'))
    })
  } finally {
    db.close()
  }
}

// Read the setting and rotate payloads in one transaction, including across tabs.
export function recoveryCopies(action: RecoveryAction): Promise<RecoveryState> {
  return transaction(manifest, action.type === 'read' ? 'readonly' : 'readwrite', (store, value) => {
    const state = readManifest(value)
    if (action.type === 'read' || (action.type === 'save' && !state.enabled)) {return state}
    if (action.type === 'disable') {
      state.enabled = false
    } else if (action.type === 'clear') {
      for (const copy of state.copies) {store.delete(copy.id)}
      state.copies = []
    } else {
      const { exportedAt } = parseWorkspaceBackup(action.contents)
      const id = crypto.randomUUID()
      state.enabled = true
      state.copies.unshift({ id, exportedAt, bytes: new Blob([action.contents]).size })
      store.put(action.contents, id)
      for (const expired of state.copies.splice(copyLimit)) {store.delete(expired.id)}
    }
    store.put(state, manifest)
    return state
  })
}

export function readRecoveryCopy(id: string) {
  return transaction(id, 'readonly', (_, contents) => {
    if (typeof contents !== 'string') {throw new Error('Missing recovery copy')}
    const { exportedAt } = parseWorkspaceBackup(contents)
    return { contents, exportedAt }
  })
}
