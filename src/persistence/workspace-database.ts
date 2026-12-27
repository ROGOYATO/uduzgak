import type { KeyValueStore } from './workspace-storage'

type SaveStatus = 'saved' | 'saving' | 'failed' | 'full' | 'conflict'

export interface WorkspaceDatabase extends KeyValueStore {
  subscribe: (listener: () => void) => () => void
  status: () => SaveStatus
  retry: () => void
}

const table = 'documents'
const revisionKey = 'revision'

export function openWorkspaceDatabase(): Promise<WorkspaceDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('uduzgak-workspace', 1)
    request.onupgradeneeded = () => request.result.createObjectStore(table)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Workspace database blocked'))
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close()
      const tx = db.transaction(table)
      const cursor = tx.objectStore(table).openCursor()
      const documents = new Map<string, string>()
      let revision = 0
      cursor.onsuccess = () => {
        const row = cursor.result
        if (!row) {return}
        if (row.key === revisionKey && typeof row.value === 'number') {revision = row.value}
        else if (typeof row.key === 'string' && typeof row.value === 'string') {documents.set(row.key, row.value)}
        else {tx.abort(); return}
        row.continue()
      }
      tx.onabort = () => {db.close(); reject(tx.error ?? new Error('Invalid workspace database'))}
      tx.oncomplete = () => resolve(createSession(db, documents, revision))
    }
  })
}

function createSession(db: IDBDatabase, documents: Map<string, string>, initialRevision: number): WorkspaceDatabase {
  const listeners = new Set<() => void>()
  let revision = initialRevision
  let status: SaveStatus = 'saved'
  let batch: { tx: IDBTransaction; accepted: boolean } | undefined
  let pending = 0

  function publish(next: SaveStatus) {
    if (status === next) {return}
    status = next
    for (const listener of listeners) {listener()}
  }

  // Workspace and preferences written by the same import share one commit.
  function begin() {
    const tx = db.transaction(table, 'readwrite')
    const current = { tx, accepted: false }
    const store = tx.objectStore(table)
    const check = store.get(revisionKey)
    let conflict = false
    check.onsuccess = () => {
      if ((check.result ?? 0) !== revision) {
        conflict = true
        tx.abort()
      } else if (status === 'failed' || status === 'full' || status === 'conflict') {
        tx.abort()
      } else {
        store.put(revision + 1, revisionKey)
      }
    }
    pending++
    tx.oncomplete = () => {
      revision++
      pending--
      if (!pending) {publish('saved')}
    }
    tx.onabort = () => {
      pending--
      if (!current.accepted) {
        if (!pending && status === 'saving') {publish('saved')}
        return
      }
      if (conflict || status === 'conflict') {publish('conflict')}
      else if (tx.error?.name === 'QuotaExceededError' || status === 'full') {publish('full')}
      else {publish('failed')}
    }
    batch = current
    queueMicrotask(() => {batch = undefined})
    return current
  }

  function setItem(key: string, value: string) {
    if (status === 'conflict' || status === 'failed' || status === 'full') {throw new Error('Resolve unsaved changes first.')}
    const current = batch ?? begin()
    try {
      current.tx.objectStore(table).put(value, key)
      current.accepted = true
    } catch (error) {
      current.tx.abort()
      batch = undefined
      throw error
    }
    documents.set(key, value)
    publish('saving')
  }

  return {
    getItem: key => documents.get(key) ?? null,
    setItem,
    status: () => status,
    subscribe(listener) {
      listeners.add(listener)
      return () => {listeners.delete(listener)}
    },
    retry() {
      if ((status !== 'failed' && status !== 'full') || pending) {return}
      publish('saving')
      try {
        for (const [key, value] of documents) {setItem(key, value)}
      } catch {
        publish('failed')
      }
    },
  }
}
