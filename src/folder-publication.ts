import { changeFolder, folderIndex, parentPath } from './domain/page-folder'
import type { WorkspaceState } from './domain/workspace'
import { readFile } from './file-store'
import type { LocalFile } from './file-store'

type Item =
  | { kind: 'note' | 'doc'; name: string; content: string }
  | { kind: 'list'; name: string; tasks: Array<{ title: string; done: boolean }> }
  | { kind: 'file'; name: string; size: number }
interface Folder { name: string; parent: number | null; items: Array<Item> }
const MiB = 1024 * 1024

export function planPublication(state: WorkspaceState, root: string, files: Array<LocalFile>) {
  const all = folderIndex(state).get(undefined)
  if (!root || !all?.has(root)) {throw new Error('Choose an existing folder.')}
  const paths = [...all].filter(path => path === root || path.startsWith(root + '/'))
  const indices = new Map(paths.map((path, i) => [path, i]))
  const folders: Array<Folder> = paths.map(path => ({
    name: path.slice(path.lastIndexOf('/') + 1), parent: indices.get(parentPath(path)) ?? null, items: [],
  }))
  function target(folder?: string) {
    const index = folder && indices.get(folder)
    return typeof index === 'number' ? folders[index] : undefined
  }
  for (const page of state.knowledgeDocuments ?? []) {
    if (!page.projectId) {target(page.folder)?.items.push({ kind: page.kind, name: page.title, content: page.content })}
  }
  const lists = new Map<string, Array<{ title: string; done: boolean }>>()
  let preserve = paths.length > 1 || state.teamPlaces?.some(place => target(place.folder))
  for (const project of state.projects) {
    const folder = target(project.folder)
    if (!folder) {continue}
    preserve = true
    if (project.archivedAt) {continue}
    const tasks: Array<{ title: string; done: boolean }> = []
    lists.set(project.id, tasks)
    folder.items.push({ kind: 'list', name: project.name, tasks })
  }
  for (const task of state.tasks) {
    if (!task.archivedAt) {lists.get(task.projectId)?.push({ title: task.title, done: task.status === 'done' })}
  }
  const catalog = new Map(files.map(file => [file.id, file]))
  const uploads = new Map<Item, LocalFile>()
  for (const place of state.filePlaces ?? []) {
    const folder = !place.projectId && target(place.folder)
    if (!folder) {continue}
    const file = catalog.get(place.id)
    if (!file) {throw new Error('A local file is unavailable. Check the folder and try again.')}
    if (file.size > 20 * MiB) {throw new Error(file.name + ' exceeds 20 MiB.')}
    const item: Item = { kind: 'file', name: file.name, size: file.size }
    uploads.set(item, file)
    folder.items.push(item)
  }
  let localCopy
  if (preserve || folders[0].items.length) {
    localCopy = root + ' (local)'
    for (let n = 2; all.has(localCopy); n++) {localCopy = root + ' (local ' + n + ')'}
  }
  changeFolder(state, undefined, root, localCopy)
  const ordered: Array<LocalFile> = []
  for (const folder of folders) {
    if (folder.name.length > 80) {throw new Error('Shorten folder names to 80 characters or fewer.')}
    const names = new Set<string>()
    for (const item of folder.items) {
      const file = uploads.get(item)
      if (file) {ordered.push(file); continue}
      const key = item.kind + '/' + item.name
      if (names.has(key)) {throw new Error('Rename the duplicate ' + item.kind + ' “' + item.name + '” in ' + folder.name + '.')}
      names.add(key)
    }
  }
  return { paths, folders, ordered, localCopy }
}

export async function publicationBody(plan: ReturnType<typeof planPublication>, request: string) {
  const manifest = new TextEncoder().encode(JSON.stringify({ request, folders: plan.folders }))
  const total = plan.ordered.reduce((size, file) => size + file.size, manifest.byteLength)
  if (total > 64 * MiB || manifest.byteLength > 4 * MiB) {
    throw new Error('Split this folder into smaller ones. Maximum 64 MiB including 4 MiB of text.')
  }
  const parts: Array<BlobPart> = [manifest]
  for (const entry of plan.ordered) {
    const file = await readFile(entry.id)
    if (file.name !== entry.name || file.size !== entry.size) {throw new Error('A file changed. Review the folder again.')}
    parts.push(file)
  }
  return { body: new Blob(parts, { type: 'application/octet-stream' }), size: String(manifest.byteLength) }
}
