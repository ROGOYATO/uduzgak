import { assertWorkspaceShape } from './workspace-storage-shapes'
import { normalizeDateCustomFieldValue, validateCustomFieldFormulaDependencies } from '../domain/custom-field'
import type { CustomFieldDefinition } from '../domain/custom-field'

import { emptyWorkspace } from '../domain/workspace'

import type { WorkspaceState } from '../domain/workspace'

import { migrateVersionedDocument, VersionedDocumentMigrationError } from './versioned-document'

import type { VersionedDocumentMigrationResult, VersionedDocumentMigrations } from './versioned-document'

export const STORAGE_KEY = 'workspace-app.workspace'
const STORAGE_VERSION = 1
const WORKSPACE_STORAGE_MIGRATIONS: VersionedDocumentMigrations = {}

export interface KeyValueStore {
  workspace?: {
    read: () => WorkspaceState | undefined
    save: (workspace: WorkspaceState) => void
    bytes: () => number
  }
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

interface StoredWorkspaceV1 {
  version: 1
  workspace: WorkspaceState
}

function invalidStorage(): never {
  throw new Error('Workspace storage is invalid')
}

export function migrateWorkspaceStorageDocument(
  value: unknown,
): VersionedDocumentMigrationResult {
  try {
    return migrateVersionedDocument(
      value,
      STORAGE_VERSION,
      WORKSPACE_STORAGE_MIGRATIONS,
    )
  } catch (error) {
    if (
      error instanceof VersionedDocumentMigrationError &&
      (error.code === 'unsupported-version' ||
        error.code === 'missing-migration')
    ) {
      throw new Error('Unsupported workspace storage version', { cause: error })
    }

    invalidStorage()
  }
}



export function loadWorkspace(store: KeyValueStore): WorkspaceState {
  if (store.workspace) {
    return store.workspace.read() ?? emptyWorkspace
  }
  const raw = store.getItem(STORAGE_KEY)

  if (raw === null) {
    return emptyWorkspace
  }

  let parsed: unknown

  try {
    parsed = JSON.parse(raw)
  } catch {
    invalidStorage()
  }

  return parseWorkspace(migrateWorkspaceStorageDocument(parsed).document.workspace)
}

function uniqueIds(records: ReadonlyArray<{ id: string }>): Set<string> {
  const ids = new Set(records.map(record => record.id))
  if (ids.size !== records.length) {invalidStorage()}
  return ids
}

function hasValidReferences(ids: ReadonlyArray<string>, available: ReadonlySet<string>): boolean {
  return new Set(ids).size === ids.length && ids.every(id => available.has(id))
}

/** Reject cycles in linear time, including disconnected components. */
function assertAcyclic(ids: ReadonlyMap<string, string>, edges: ReadonlyArray<readonly [string, string]>) {
  if (!edges.length) {return}
  const incoming = new Map<string, number>()
  const outgoing = new Map<string, Array<string>>()
  for (const [source, target] of edges) {
    if (!ids.has(source) || !ids.has(target)) {invalidStorage()}
    if (!incoming.has(source)) {incoming.set(source, 0)}
    incoming.set(target, (incoming.get(target) ?? 0) + 1)
    const targets = outgoing.get(source)
    if (targets) {targets.push(target)} else {outgoing.set(source, [target])}
  }
  const ready: Array<string> = []
  for (const [id, count] of incoming) {if (!count) {ready.push(id)}}
  let processed = 0
  while (processed < ready.length) {
    const source = ready[processed++]
    for (const target of outgoing.get(source) ?? []) {
      const count = incoming.get(target)
      if (count === undefined) {invalidStorage()}
      incoming.set(target, count - 1)
      if (count === 1) {ready.push(target)}
    }
  }
  if (processed !== incoming.size) {invalidStorage()}
}

function isValidStoredFieldValue(field: CustomFieldDefinition, value: unknown): boolean {
  switch (field.type) {
    case 'text': return typeof value === 'string'
    case 'number': return typeof value === 'number' && Number.isFinite(value)
    case 'checkbox': return typeof value === 'boolean'
    case 'select': return typeof value === 'string' && (field.options ?? []).some(option => option.id === value)
    case 'formula': return false
    case 'date':
      if (typeof value !== 'string') {return false}
      try {
        return normalizeDateCustomFieldValue(value) === value
      } catch {
        return false
      }
  }
}

/** Shared validation boundary for stored and imported Workspace values. */
export function parseWorkspace(value: unknown): WorkspaceState {
  assertWorkspaceShape(value)
  const workspace = value
  const areas = workspace.areas ?? []
  const lists = workspace.lists ?? []
  const tags = workspace.tags ?? []
  const people = workspace.people ?? []
  const fields = workspace.customFields ?? []
  const relationships = workspace.relationships ?? []
  const goals = workspace.goals ?? []
  const knowledgeDocuments = workspace.knowledgeDocuments ?? []
  const tasks = workspace.tasks

  if ((workspace.activity ?? []).some((entry, index) => entry.sequence !== index + 1)) {invalidStorage()}
  uniqueIds(workspace.automations ?? [])
  uniqueIds(goals)
  uniqueIds(knowledgeDocuments)
  uniqueIds(workspace.projectTemplates ?? [])
  uniqueIds(workspace.taskTemplates ?? [])
  uniqueIds(lists)
  uniqueIds(fields)
  uniqueIds(relationships)

  const areaIds = uniqueIds(areas)
  const tagIds = uniqueIds(tags)
  const personIds = uniqueIds(people)
  const projectIds = uniqueIds(workspace.projects)
  const parents: Array<readonly [string, string]> = []
  const fieldById = new Map(fields.map(field => [field.id, field]))
  const listProjectById = new Map(lists.map(list => [list.id, list.projectId]))
  const projectByTaskId = new Map<string, string>()
  for (const task of tasks) {
    if (projectByTaskId.has(task.id)) {invalidStorage()}
    projectByTaskId.set(task.id, task.projectId)
  }

  try {
    validateCustomFieldFormulaDependencies(fields)
  } catch {
    invalidStorage()
  }

  for (const project of workspace.projects) {
    if (project.areaId !== undefined && !areaIds.has(project.areaId)) {invalidStorage()}
  }
  uniqueIds(workspace.teamPlaces ?? [])
  uniqueIds(workspace.filePlaces ?? [])
  for (const item of workspace.filePlaces ?? []) {
    if (item.projectId !== undefined && !projectIds.has(item.projectId)) {invalidStorage()}
  }
  const folderKeys = new Set<string>()
  for (const folder of workspace.folders ?? []) {
    const key = JSON.stringify([folder.projectId, folder.path])
    if (folderKeys.has(key) || (folder.projectId !== undefined && !projectIds.has(folder.projectId))) {invalidStorage()}
    folderKeys.add(key)
  }
  for (const document of knowledgeDocuments) {
    if (document.projectId !== undefined && !projectIds.has(document.projectId)) {invalidStorage()}
  }
  for (const goal of goals) {
    if ((goal.linkedTaskIds ?? []).some(id => !projectByTaskId.has(id))) {invalidStorage()}
  }
  for (const list of lists) {
    if (!projectIds.has(list.projectId)) {invalidStorage()}
  }

  for (const task of tasks) {
    if (!projectIds.has(task.projectId)) {invalidStorage()}
    if (task.listId !== undefined && listProjectById.get(task.listId) !== task.projectId) {invalidStorage()}
    if (task.parentTaskId !== undefined) {
      if (projectByTaskId.get(task.parentTaskId) !== task.projectId) {invalidStorage()}
      parents.push([task.id, task.parentTaskId])
    }
    if (task.checklist) {uniqueIds(task.checklist)}
    if (task.tagIds && !hasValidReferences(task.tagIds, tagIds)) {invalidStorage()}
    if (task.assigneeIds && !hasValidReferences(task.assigneeIds, personIds)) {invalidStorage()}
    if (!task.customFieldValues) {continue}
    for (const [fieldId, fieldValue] of Object.entries(task.customFieldValues)) {
      const field = fieldById.get(fieldId)
      if (!field || !isValidStoredFieldValue(field, fieldValue)) {invalidStorage()}
    }
  }

  const keys = new Set<string>()
  const dependencies: Array<readonly [string, string]> = []
  for (const relationship of relationships) {
    const { sourceTaskId, targetTaskId, type } = relationship
    if (sourceTaskId === targetTaskId || !projectByTaskId.has(sourceTaskId) || !projectByTaskId.has(targetTaskId)) {invalidStorage()}
    const endpoints = type === 'related' ? [sourceTaskId, targetTaskId].sort() : [sourceTaskId, targetTaskId]
    const key = JSON.stringify([type, ...endpoints])
    if (keys.has(key)) {invalidStorage()}
    keys.add(key)
    if (type === 'blocks') {dependencies.push([sourceTaskId, targetTaskId])}
  }

  assertAcyclic(projectByTaskId, dependencies)
  assertAcyclic(projectByTaskId, parents)
  return workspace
}

export function saveWorkspace(
  store: KeyValueStore,
  workspace: WorkspaceState,
): void {
  const document: StoredWorkspaceV1 = {
    version: STORAGE_VERSION,
    workspace,
  }

  try {
    if (store.workspace) {store.workspace.save(workspace)}
    else {store.setItem(STORAGE_KEY, JSON.stringify(document))}
  } catch (error) {
    if (error instanceof Error && error.name === 'QuotaExceededError') {
      throw new Error('Workspace not saved. Browser storage is full. Export a backup from Data & sync before freeing space, then retry.', { cause: error })
    }
    throw error
  }
}

export function savedWorkspaceBytes(storage: KeyValueStore): number {
  if (storage.workspace) {return storage.workspace.bytes()}
  return new Blob([storage.getItem(STORAGE_KEY) ?? '']).size
}
