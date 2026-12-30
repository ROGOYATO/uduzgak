export interface LocalFile {
  id: string
  name: string
  size: number
  type: string
  added: number
}

function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('uduzgak-files', 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('catalog', { keyPath: 'id' })
      request.result.createObjectStore('content')
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function transact<T>(mode: IDBTransactionMode, start: (tx: IDBTransaction) => IDBRequest<T>): Promise<T> {
  const db = await database()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(['catalog', 'content'], mode)
      tx.onabort = () => reject(tx.error)
      try {
        const request = start(tx)
        tx.oncomplete = () => resolve(request.result)
      } catch (error) {
        tx.abort()
        reject(error)
      }
    })
  } finally {db.close()}
}

export async function addFile(file: File) {
  const id = crypto.randomUUID()
  // Store bytes, since private WebKit contexts reject File and Blob records.
  const bytes = new Uint8Array(await file.arrayBuffer())
  const entry: LocalFile = { id, name: file.name, size: file.size, type: file.type, added: Date.now() }
  await transact('readwrite', tx => {
    tx.objectStore('catalog').add(entry)
    return tx.objectStore('content').add({ bytes, name: file.name, type: file.type, lastModified: file.lastModified }, id)
  })
  window.dispatchEvent(new Event('local-files-changed'))
  return id
}

export async function removeFile(id: string) {
  await transact('readwrite', tx => {
    tx.objectStore('catalog').delete(id)
    return tx.objectStore('content').delete(id)
  })
  window.dispatchEvent(new Event('local-files-changed'))
}

function isEntry(value: unknown): value is LocalFile {
  return !!value && typeof value === 'object' &&
    'id' in value && typeof value.id === 'string' &&
    'name' in value && typeof value.name === 'string' &&
    'type' in value && typeof value.type === 'string' &&
    'added' in value && typeof value.added === 'number' &&
    'size' in value && typeof value.size === 'number'
}

export async function listFiles() {
  const entries: Array<unknown> = await transact('readonly', tx => tx.objectStore('catalog').getAll())
  return entries.filter(isEntry).sort((a, b) => b.added - a.added)
}

export async function readFile(id: string) {
  const file: unknown = await transact('readonly', tx => tx.objectStore('content').get(id))
  if (!file || typeof file !== 'object' ||
    !('name' in file) || typeof file.name !== 'string' ||
    !('type' in file) || typeof file.type !== 'string' ||
    !('lastModified' in file) || typeof file.lastModified !== 'number' ||
    !('bytes' in file) || !ArrayBuffer.isView(file.bytes)) {
    throw new Error('This file is unavailable on this device.')
  }
  const bytes = new Uint8Array(file.bytes.buffer, file.bytes.byteOffset, file.bytes.byteLength)
  return new File([bytes.slice()], file.name, { type: file.type, lastModified: file.lastModified })
}

export function download(blob: Blob, name: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30_000)
}

export function fileSize(bytes: number) {
  if (bytes < 1024) {return bytes + ' B'}
  return bytes < 1_048_576 ? (bytes / 1024).toFixed(1) + ' KB' : (bytes / 1_048_576).toFixed(1) + ' MB'
}
