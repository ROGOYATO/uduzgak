import { readRows, writeRows } from './workspace-rows'
import type { WorkspaceSnapshot } from './workspace-rows'
import { STORAGE_KEY } from './workspace-storage'
import type { KeyValueStore } from './workspace-storage'

type SaveStatus = 'saved' | 'saving' | 'failed' | 'full' | 'conflict'

export interface WorkspaceDatabase extends KeyValueStore {
  subscribe: (listener: () => void) => () => void
  status: () => SaveStatus
  retry: () => void
}

const table = 'documents'
const tables = [table, 'tasks', 'activity']
const revisionKey = 'revision'

export function openWorkspaceDatabase(): Promise<WorkspaceDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('uduzgak-records', 1)
    request.onupgradeneeded = () => {
      for (const name of tables) {request.result.createObjectStore(name)}
    }
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Workspace database blocked'))
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close()
      const tx = db.transaction(tables)
      const tasks = tx.objectStore('tasks').getAll()
      const activity = tx.objectStore('activity').getAll()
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
      tx.oncomplete = () => {
        const header = documents.get(STORAGE_KEY)
        documents.delete(STORAGE_KEY)
        try {
          resolve(createSession(db, documents, revision, readRows(header, tasks.result, activity.result)))
        } catch {
          resolve(createSession(db, documents, revision, undefined, true))
        }
      }
    }
  })
}

function createSession(db: IDBDatabase, documents: Map<string, string>, initialRevision: number, snapshot?: WorkspaceSnapshot, invalid = false): WorkspaceDatabase {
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
    const tx = db.transaction(tables, 'readwrite')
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

  function write(action: (tx: IDBTransaction) => void) {
    if (status === 'conflict' || status === 'failed' || status === 'full') {throw new Error('Resolve unsaved changes first.')}
    const current = batch ?? begin()
    try {
      action(current.tx)
      current.accepted = true
    } catch (error) {
      current.tx.abort()
      batch = undefined
      throw error
    }
    publish('saving')
  }

  function setItem(key: string, value: string) {
    write(tx => tx.objectStore(table).put(value, key))
    documents.set(key, value)
  }

  function save(value: WorkspaceSnapshot['workspace'], replace = false) {
    write(tx => {
      if (invalid || replace) {
        tx.objectStore('tasks').clear()
        tx.objectStore('activity').clear()
      }
      const next = writeRows(tx, value, replace ? undefined : snapshot)
      tx.objectStore(table).put(next.header, STORAGE_KEY)
      snapshot = next.snapshot
      invalid = false
    })
  }

  return {
    workspace: {
      read() {
        if (invalid) {throw new Error('Invalid saved workspace')}
        return snapshot?.workspace
      },
      bytes: () => snapshot?.bytes ?? 0,
      save,
    },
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
        if (snapshot) {save(snapshot.workspace, true)}
        for (const [key, value] of documents) {setItem(key, value)}
      } catch {
        publish('failed')
      }
    },
  }
}
