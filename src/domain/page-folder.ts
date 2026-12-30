import type { WorkspaceState } from './workspace-model'

export function validFolder<T>(value: T): boolean {
  if (value === undefined) {return true}
  if (typeof value !== 'string' || value.length > 240) {return false}
  const parts = value.split('/')
  return parts.length <= 6 && parts.every(name => name && name.trim() === name && name !== '.' && name !== '..')
}

export function inFolder<T extends { folder?: string }>(item: T, folder?: string): T {
  if (!validFolder(folder)) {throw new Error('Use up to six folder names separated by /')}
  const next = { ...item }
  if (folder) {next.folder = folder}
  else {delete next.folder}
  return next
}

export interface PageFolder {
  projectId?: string
  path: string
}

export function parentPath(path: string) {
  return path.split('/').slice(0, -1).join('/')
}

export function childPath(parent: string | undefined, name: string) {
  return parent ? parent + '/' + name : name
}

// Older items can carry a path without explicit folder records.
export function folderIndex(state: Pick<WorkspaceState, 'folders' | 'lists' | 'knowledgeDocuments' | 'projects' | 'filePlaces'>) {
  const index = new Map<string | undefined, Set<string>>()
  function add(projectId: string | undefined, path?: string) {
    if (!path) {return}
    const paths = index.get(projectId) ?? new Set<string>()
    let prefix = ''
    for (const part of path.split('/')) {
      prefix = childPath(prefix, part)
      paths.add(prefix)
    }
    index.set(projectId, paths)
  }
  for (const entry of state.folders ?? []) {add(entry.projectId, entry.path)}
  for (const project of state.projects) {add(undefined, project.folder)}
  for (const item of state.filePlaces ?? []) {add(item.projectId, item.folder)}
  for (const entry of state.lists ?? []) {add(entry.projectId, entry.folder)}
  for (const entry of state.knowledgeDocuments ?? []) {add(entry.projectId, entry.folder)}
  return index
}

export function changeFolder(state: WorkspaceState, projectId: string | undefined, from?: string, to?: string): WorkspaceState {
  if (projectId !== undefined && !state.projects.some(project => project.id === projectId)) {throw new Error('Project not found.')}
  if ((!from && !to) || !validFolder(to) || !validFolder(from)) {throw new Error('Choose a valid folder up to six levels deep.')}
  const paths = folderIndex(state).get(projectId) ?? new Set<string>()
  if (from && !paths.has(from)) {throw new Error('Folder not found.')}
  if (from && to === from) {return state}
  if (to && paths.has(to)) {throw new Error('A folder with that name already exists here.')}
  if (to && parentPath(to) && !paths.has(parentPath(to))) {throw new Error('Parent folder not found.')}
  if (from && to?.startsWith(from + '/')) {throw new Error('A folder cannot contain itself.')}
  function moved(path: string) {
    if (!from) {return path}
    if (path === from) {return to ?? parentPath(from)}
    if (!path.startsWith(from + '/')) {return path}
    return childPath(to ?? parentPath(from), path.slice(from.length + 1))
  }
  const changed = new Set<string>()
  for (const path of paths) {
    if (from === path && !to) {continue}
    const next = moved(path)
    if (!validFolder(next)) {throw new Error('The resulting folder path would be too deep or too long.')}
    if (changed.has(next)) {throw new Error('A subfolder with that name already exists at this location.')}
    changed.add(next)
  }
  if (to) {changed.add(to)}
  const folders = (state.folders ?? []).filter(entry => entry.projectId !== projectId)
  for (const path of changed) {folders.push({ projectId, path })}
  function relocate<T extends { projectId?: string; folder?: string }>(item: T): T {
    if (item.projectId !== projectId || !item.folder) {return item}
    const path = moved(item.folder)
    return path === item.folder ? item : inFolder(item, path || undefined)
  }
  return { ...state, folders, projects: projectId ? state.projects : state.projects.map(relocate),
    teamPlaces: projectId ? state.teamPlaces : state.teamPlaces?.map(relocate).filter(item => item.folder),
    filePlaces: state.filePlaces?.map(relocate), lists: state.lists?.map(relocate), knowledgeDocuments: state.knowledgeDocuments?.map(relocate) }
}
