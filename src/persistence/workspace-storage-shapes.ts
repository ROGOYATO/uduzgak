import { validFolder } from '../domain/page-folder'
import { isRecord, hasOnlyKeys } from './raw-document'
import { validateAutomation } from '../domain/automation'

import { validateGoal } from '../domain/goal'

import { validateKnowledgeDocument } from '../domain/knowledge-document'

import { isTaskRelationshipType } from '../domain/task-relationship'
import type { WorkspaceState } from '../domain/workspace'
import { assertTaskRecurrenceRule, isCalendarDate } from '../domain/task'
import type { TaskAttachment, TaskTimeEntry } from '../domain/task'
import type { TaskTemplateTask } from '../domain/task-template'
import type { ProjectTemplateList, ProjectTemplateTask } from '../domain/project-template'
import type { CustomFieldOption } from '../domain/custom-field'

function isValidKnowledgeDocument(value: unknown): boolean {
  if (!isRecord(value)) {
    return false
  }

  try {
    validateKnowledgeDocument(value)
    if (!validFolder(value.folder)) {return false}
    return true
  } catch {
    return false
  }
}

function isValidGoal(value: unknown): boolean {
  if (!isRecord(value)) {
    return false
  }

  try {
    validateGoal(value)
    return true
  } catch {
    return false
  }
}

function isValidAutomation(value: unknown): boolean {
  if (!isRecord(value)) {
    return false
  }

  try {
    validateAutomation(value)
    return true
  } catch {
    return false
  }
}

function isValidTaskTimeEstimate(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value) && value > 0
}

function isValidTaskTimeEntry(value: unknown): value is TaskTimeEntry {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.trim().length > 0 &&
    typeof value.durationMs === 'number' &&
    Number.isFinite(value.durationMs) &&
    Number.isInteger(value.durationMs) &&
    value.durationMs > 0 &&
    isIsoInstant(value.recordedAt)
  )
}

function isValidTaskAttachment(value: unknown): value is TaskAttachment {
  return (
    isRecord(value) && (value.fileId === undefined || typeof value.fileId === "string") &&
    typeof value.id === 'string' &&
    value.id.trim().length > 0 &&
    typeof value.name === 'string' &&
    value.name.trim().length > 0 &&
    typeof value.sizeBytes === 'number' &&
    Number.isSafeInteger(value.sizeBytes) &&
    value.sizeBytes >= 0 &&
    (value.mediaType === undefined ||
      (typeof value.mediaType === 'string' &&
        value.mediaType.trim().length > 0)) &&
    isIsoInstant(value.addedAt)
  )
}

function isIsoInstant(value: unknown): value is string {
  if (typeof value !== 'string') {
    return false
  }

  const instant = new Date(value)

  return (
    !Number.isNaN(instant.getTime()) &&
    instant.toISOString() === value
  )
}


function isNonBlankString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function isValidTaskActivityStatus(value: unknown): boolean {
  return value === 'todo' || value === 'doing' || value === 'done'
}

function isValidTaskActivityPriority(value: unknown): boolean {
  return value === 'low' || value === 'normal' || value === 'high'
}

function isValidTaskActivityDate(value: unknown): boolean {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }

  const instant = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(instant.getTime()) && instant.toISOString().slice(0, 10) === value
}

function isValidNullableTaskActivityDate(value: unknown): boolean {
  return value === null || isValidTaskActivityDate(value)
}

function isValidTaskActivityListContext(
  id: unknown,
  name: unknown,
): boolean {
  return (
    (id === null && name === null) ||
    (isNonBlankString(id) && isNonBlankString(name))
  )
}

function isValidTaskActivityEvent(value: unknown): boolean {
  if (!isRecord(value) || !isNonBlankString(value.kind)) {
    return false
  }

  switch (value.kind) {
    case 'task.created': {
      if (
        !hasOnlyKeys(value, [
          'kind',
          'projectId',
          'projectName',
          'listId',
          'listName',
        ]) ||
        !isNonBlankString(value.projectId) ||
        !isNonBlankString(value.projectName)
      ) {
        return false
      }

      const hasListId = value.listId !== undefined
      const hasListName = value.listName !== undefined
      return (
        hasListId === hasListName &&
        (!hasListId ||
          (isNonBlankString(value.listId) && isNonBlankString(value.listName)))
      )
    }

    case 'task.titleChanged':
      return (
        hasOnlyKeys(value, ['kind', 'from', 'to']) &&
        isNonBlankString(value.from) &&
        isNonBlankString(value.to)
      )

    case 'task.statusChanged':
      return (
        hasOnlyKeys(value, ['kind', 'from', 'to']) &&
        isValidTaskActivityStatus(value.from) &&
        isValidTaskActivityStatus(value.to)
      )

    case 'task.priorityChanged':
      return (
        hasOnlyKeys(value, ['kind', 'from', 'to']) &&
        isValidTaskActivityPriority(value.from) &&
        isValidTaskActivityPriority(value.to)
      )

    case 'task.startDateChanged':
    case 'task.dueDateChanged':
      return (
        hasOnlyKeys(value, ['kind', 'from', 'to']) &&
        isValidNullableTaskActivityDate(value.from) &&
        isValidNullableTaskActivityDate(value.to)
      )

    case 'task.projectChanged':
      return (
        hasOnlyKeys(value, [
          'kind',
          'fromProjectId',
          'fromProjectName',
          'toProjectId',
          'toProjectName',
        ]) &&
        isNonBlankString(value.fromProjectId) &&
        isNonBlankString(value.fromProjectName) &&
        isNonBlankString(value.toProjectId) &&
        isNonBlankString(value.toProjectName)
      )

    case 'task.listChanged':
      return (
        hasOnlyKeys(value, [
          'kind',
          'fromListId',
          'fromListName',
          'toListId',
          'toListName',
        ]) &&
        isValidTaskActivityListContext(value.fromListId, value.fromListName) &&
        isValidTaskActivityListContext(value.toListId, value.toListName)
      )

    case 'task.archived':
    case 'task.restored':
    case 'task.deleted':
      return hasOnlyKeys(value, ['kind'])

    default:
      return false
  }
}

function isValidTaskActivityEntry(value: unknown): boolean {
  return (
    isRecord(value) &&
    hasOnlyKeys(value, [
      'sequence',
      'occurredAt',
      'taskId',
      'taskTitle',
      'event',
    ]) &&
    typeof value.sequence === 'number' &&
    Number.isSafeInteger(value.sequence) &&
    value.sequence > 0 &&
    isIsoInstant(value.occurredAt) &&
    isNonBlankString(value.taskId) &&
    isNonBlankString(value.taskTitle) &&
    isValidTaskActivityEvent(value.event)
  )
}


function isValidProject(value: unknown): boolean {
  return (
    isRecord(value) && validFolder(value.folder) &&
    typeof value.id === 'string' &&
    value.id.trim().length > 0 &&
    typeof value.name === 'string' &&
    value.name.trim().length > 0 &&
    isIsoInstant(value.createdAt) &&
    (value.archivedAt === undefined || isIsoInstant(value.archivedAt)) &&
    (value.description === undefined ||
      typeof value.description === 'string') &&
    (value.areaId === undefined ||
      (typeof value.areaId === 'string' && value.areaId.trim().length > 0))
  )
}


function isValidTaskTemplateTask(value: unknown): value is TaskTemplateTask {
  return (
    isRecord(value) &&
    typeof value.key === 'string' &&
    value.key.trim().length > 0 &&
    typeof value.title === 'string' &&
    value.title.trim().length > 0 &&
    (value.status === 'todo' ||
      value.status === 'doing' ||
      value.status === 'done') &&
    (value.priority === 'low' ||
      value.priority === 'normal' ||
      value.priority === 'high') &&
    (value.description === undefined || typeof value.description === 'string') &&
    (value.estimateMinutes === undefined || isValidTaskTimeEstimate(value.estimateMinutes)) &&
    value.timeEntries === undefined &&
    value.timerStartedAt === undefined &&
    value.attachments === undefined &&
    (value.parentTaskKey === undefined ||
      (typeof value.parentTaskKey === 'string' &&
        value.parentTaskKey.trim().length > 0)) &&
    (value.checklist === undefined ||
      (Array.isArray(value.checklist) &&
        value.checklist.every(isValidProjectTemplateChecklistItem)))
  )
}

function isValidTaskTemplate(value: unknown): boolean {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    value.id.trim().length === 0 ||
    typeof value.name !== 'string' ||
    value.name.trim().length === 0 ||
    !isIsoInstant(value.createdAt) ||
    typeof value.rootTaskKey !== 'string' ||
    value.rootTaskKey.trim().length === 0 ||
    !Array.isArray(value.tasks) ||
    value.tasks.length === 0 ||
    !value.tasks.every(isValidTaskTemplateTask)
  ) {
    return false
  }

  const tasks = value.tasks
  const taskKeys = new Set(tasks.map((task) => task.key))

  if (
    taskKeys.size !== tasks.length ||
    !taskKeys.has(value.rootTaskKey)
  ) {
    return false
  }

  const tasksByKey = new Map(tasks.map((task) => [task.key, task]))
  const root = tasksByKey.get(value.rootTaskKey)

  if (root?.parentTaskKey !== undefined) {
    return false
  }

  for (const task of tasks) {
    const visited = new Set<string>()
    let current = task

    while (current.key !== value.rootTaskKey) {
      if (
        current.parentTaskKey === undefined ||
        visited.has(current.key)
      ) {
        return false
      }

      visited.add(current.key)
      const parent = tasksByKey.get(current.parentTaskKey)

      if (parent === undefined) {
        return false
      }

      current = parent
    }
  }

  return true
}

function isValidProjectTemplateList(value: unknown): value is ProjectTemplateList {
  return (
    isRecord(value) &&
    typeof value.key === 'string' &&
    value.key.trim().length > 0 &&
    typeof value.name === 'string' &&
    value.name.trim().length > 0
  )
}

function isValidProjectTemplateChecklistItem(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.text === 'string' &&
    value.text.trim().length > 0 &&
    typeof value.completed === 'boolean'
  )
}

function isValidProjectTemplateTask(value: unknown): value is ProjectTemplateTask {
  return isRecord(value) && isValidTaskTemplateTask(value) &&
    (value.listKey === undefined || isNonBlankString(value.listKey))
}

function isValidProjectTemplate(value: unknown): boolean {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    value.id.trim().length === 0 ||
    typeof value.name !== 'string' ||
    value.name.trim().length === 0 ||
    !isIsoInstant(value.createdAt) ||
    typeof value.projectName !== 'string' ||
    value.projectName.trim().length === 0 ||
    (value.projectDescription !== undefined &&
      typeof value.projectDescription !== 'string') ||
    !Array.isArray(value.lists) ||
    !Array.isArray(value.tasks) ||
    !value.lists.every(isValidProjectTemplateList) ||
    !value.tasks.every(isValidProjectTemplateTask)
  ) {
    return false
  }

  const lists = value.lists
  const tasks = value.tasks
  const listKeys = new Set(lists.map((list) => list.key))
  const taskKeys = new Set(tasks.map((task) => task.key))

  if (listKeys.size !== lists.length || taskKeys.size !== tasks.length) {
    return false
  }

  if (
    tasks.some(
      (task) =>
        (task.listKey !== undefined && !listKeys.has(task.listKey)) ||
        (task.parentTaskKey !== undefined &&
          (!taskKeys.has(task.parentTaskKey) ||
            task.parentTaskKey === task.key)),
    )
  ) {
    return false
  }

  const tasksByKey = new Map(tasks.map((task) => [task.key, task]))

  for (const task of tasks) {
    const visited = new Set<string>()
    let current = task

    while (current.parentTaskKey !== undefined) {
      if (visited.has(current.key)) {
        return false
      }

      visited.add(current.key)
      const parent = tasksByKey.get(current.parentTaskKey)

      if (parent === undefined) {
        return false
      }

      current = parent
    }
  }

  return true
}


function isValidTaskList(value: unknown): boolean {
  return (
    isRecord(value) && validFolder(value.folder) &&
    typeof value.id === 'string' &&
    value.id.trim().length > 0 &&
    typeof value.projectId === 'string' &&
    value.projectId.trim().length > 0 &&
    typeof value.name === 'string' &&
    value.name.trim().length > 0 &&
    isIsoInstant(value.createdAt)
  )
}


function isValidChecklistItem(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.trim().length > 0 &&
    typeof value.text === 'string' &&
    value.text.trim().length > 0 &&
    typeof value.completed === 'boolean'
  )
}


function isValidTaskRelationship(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.trim().length > 0 &&
    isTaskRelationshipType(value.type) &&
    typeof value.sourceTaskId === 'string' &&
    value.sourceTaskId.trim().length > 0 &&
    typeof value.targetTaskId === 'string' &&
    value.targetTaskId.trim().length > 0 &&
    isIsoInstant(value.createdAt)
  )
}


function isValidCustomFieldFormula(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.leftFieldId === 'string' &&
    value.leftFieldId.length > 0 &&
    value.leftFieldId.trim() === value.leftFieldId &&
    (value.operator === '+' ||
      value.operator === '-' ||
      value.operator === '*' ||
      value.operator === '/') &&
    typeof value.rightFieldId === 'string' &&
    value.rightFieldId.length > 0 &&
    value.rightFieldId.trim() === value.rightFieldId
  )
}

function isValidCustomField(value: unknown): boolean {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    value.id.trim().length === 0 ||
    typeof value.name !== 'string' ||
    value.name.trim().length === 0 ||
    (value.type !== 'text' &&
      value.type !== 'number' &&
      value.type !== 'checkbox' &&
      value.type !== 'select' &&
      value.type !== 'date' &&
      value.type !== 'formula') ||
    !isIsoInstant(value.createdAt)
  ) {
    return false
  }

  if (value.type === 'formula') {
    return (
      value.options === undefined &&
      (value.formula === undefined || isValidCustomFieldFormula(value.formula))
    )
  }

  if (value.formula !== undefined) {
    return false
  }

  if (value.type !== 'select') {
    return value.options === undefined
  }

  if (!Array.isArray(value.options)) {
    return false
  }

  const options: Array<unknown> = value.options

  if (
    !options.every(
      (option): option is CustomFieldOption =>
        isRecord(option) &&
        typeof option.id === 'string' &&
        option.id.trim().length > 0 &&
        typeof option.name === 'string' &&
        option.name.trim().length > 0,
    )
  ) {
    return false
  }

  const optionIds = new Set(
    options.map((option) => option.id),
  )

  return optionIds.size === options.length
}


function isValidPerson(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.trim().length > 0 &&
    typeof value.name === 'string' &&
    value.name.trim().length > 0 &&
    isIsoInstant(value.createdAt)
  )
}


function isValidTag(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.trim().length > 0 &&
    typeof value.name === 'string' &&
    value.name.trim().length > 0 &&
    isIsoInstant(value.createdAt)
  )
}


function isValidArea(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.trim().length > 0 &&
    typeof value.name === 'string' &&
    value.name.trim().length > 0 &&
    isIsoInstant(value.createdAt)
  )
}


function isValidTask(value: unknown): boolean {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    value.id.trim().length === 0 ||
    typeof value.projectId !== 'string' ||
    value.projectId.trim().length === 0 ||
    typeof value.title !== 'string' ||
    value.title.trim().length === 0 ||
    (value.status !== 'todo' &&
      value.status !== 'doing' &&
      value.status !== 'done') ||
    (value.priority !== 'low' &&
      value.priority !== 'normal' &&
      value.priority !== 'high') ||
    !isIsoInstant(value.createdAt) ||
    (value.archivedAt !== undefined && !isIsoInstant(value.archivedAt)) ||
    (value.isMilestone !== undefined && typeof value.isMilestone !== 'boolean') ||
    (value.ganttBaseline !== undefined &&
      (!isRecord(value.ganttBaseline) ||
        typeof value.ganttBaseline.startDate !== 'string' ||
        typeof value.ganttBaseline.dueDate !== 'string' ||
        !isValidTaskActivityDate(value.ganttBaseline.startDate) ||
        !isValidTaskActivityDate(value.ganttBaseline.dueDate) ||
        value.ganttBaseline.startDate > value.ganttBaseline.dueDate ||
        !isIsoInstant(value.ganttBaseline.capturedAt))) ||
    (value.description !== undefined &&
      typeof value.description !== 'string') ||
    (value.estimateMinutes !== undefined && !isValidTaskTimeEstimate(value.estimateMinutes)) ||
    (value.timeEntries !== undefined &&
      (!Array.isArray(value.timeEntries) ||
        !value.timeEntries.every(isValidTaskTimeEntry))) ||
    (value.timerStartedAt !== undefined && !isIsoInstant(value.timerStartedAt)) ||
    (value.attachments !== undefined &&
      (!Array.isArray(value.attachments) ||
        !value.attachments.every(isValidTaskAttachment))) ||
    (value.listId !== undefined &&
      (typeof value.listId !== 'string' || value.listId.trim().length === 0)) ||
    (value.parentTaskId !== undefined &&
      (typeof value.parentTaskId !== 'string' ||
        value.parentTaskId.trim().length === 0)) ||
    (value.checklist !== undefined &&
      (!Array.isArray(value.checklist) ||
        !value.checklist.every(isValidChecklistItem))) ||
    (value.tagIds !== undefined &&
      (!Array.isArray(value.tagIds) ||
        !value.tagIds.every(
          (tagId) => typeof tagId === 'string' && tagId.trim().length > 0,
        ))) ||
    (value.assigneeIds !== undefined &&
      (!Array.isArray(value.assigneeIds) ||
        !value.assigneeIds.every(
          (personId) =>
            typeof personId === 'string' && personId.trim().length > 0,
        ))) ||
    (value.customFieldValues !== undefined &&
      (!isRecord(value.customFieldValues) ||
        Array.isArray(value.customFieldValues)))
  ) {
    return false
  }

  if (value.timeEntries !== undefined) {
    const entryIds = new Set(
      value.timeEntries.map((entry) => entry.id),
    )

    if (entryIds.size !== value.timeEntries.length) {
      return false
    }
  }

  if (value.attachments !== undefined) {
    const attachmentIds = new Set(
      value.attachments.map(
        (attachment) => attachment.id,
      ),
    )

    if (attachmentIds.size !== value.attachments.length) {
      return false
    }
  }

  const { startDate, dueDate, recurrence } = value
  if (startDate !== undefined && (typeof startDate !== 'string' || !isCalendarDate(startDate))) {return false}
  if (dueDate !== undefined && (typeof dueDate !== 'string' || !isCalendarDate(dueDate))) {return false}
  if (startDate !== undefined && dueDate !== undefined && startDate > dueDate) {return false}

  if (recurrence !== undefined) {
    if (dueDate === undefined) {return false}
    try {
      assertTaskRecurrenceRule(recurrence)
    } catch {
      return false
    }
  }

  return true
}

export function assertWorkspaceShape(workspace: unknown): asserts workspace is WorkspaceState {
  if (
    !isRecord(workspace) ||
    (workspace.teamPlaces !== undefined && (!Array.isArray(workspace.teamPlaces) ||
      !workspace.teamPlaces.every((item: unknown) => isRecord(item) && typeof item.id === 'string' && item.id &&
        typeof item.folder === 'string' && validFolder(item.folder)))) ||
    (workspace.filePlaces !== undefined && (!Array.isArray(workspace.filePlaces) ||
      !workspace.filePlaces.every((item: unknown) => isRecord(item) && typeof item.id === 'string' && item.id &&
        validFolder(item.folder) && (item.projectId === undefined || typeof item.projectId === 'string')))) ||
    (workspace.folders !== undefined && (!Array.isArray(workspace.folders) ||
      !workspace.folders.every((entry: unknown) => isRecord(entry) && typeof entry.path === 'string' &&
        validFolder(entry.path) && (entry.projectId === undefined || typeof entry.projectId === 'string')))) ||
    (workspace.areas !== undefined && !Array.isArray(workspace.areas)) ||
    (workspace.lists !== undefined && !Array.isArray(workspace.lists)) ||
    (workspace.tags !== undefined && !Array.isArray(workspace.tags)) ||
    (workspace.people !== undefined && !Array.isArray(workspace.people)) ||
    (workspace.customFields !== undefined &&
      !Array.isArray(workspace.customFields)) ||
    (workspace.relationships !== undefined &&
      !Array.isArray(workspace.relationships)) ||
    (workspace.projectTemplates !== undefined &&
      !Array.isArray(workspace.projectTemplates)) ||
    (workspace.taskTemplates !== undefined &&
      !Array.isArray(workspace.taskTemplates)) ||
    (workspace.activity !== undefined && !Array.isArray(workspace.activity)) ||
    (workspace.automations !== undefined && !Array.isArray(workspace.automations)) ||
    (workspace.goals !== undefined && !Array.isArray(workspace.goals)) ||
    (workspace.knowledgeDocuments !== undefined &&
      !Array.isArray(workspace.knowledgeDocuments)) ||
    !Array.isArray(workspace.projects) ||
    !Array.isArray(workspace.tasks)
  ) {
    throw new Error('Workspace storage is invalid')
  }

  const areas = workspace.areas ?? []
  const lists = workspace.lists ?? []
  const tags = workspace.tags ?? []
  const people = workspace.people ?? []
  const customFields = workspace.customFields ?? []
  const relationships = workspace.relationships ?? []
  const projectTemplates = workspace.projectTemplates ?? []
  const taskTemplates = workspace.taskTemplates ?? []
  const activity = workspace.activity ?? []
  const automations = workspace.automations ?? []
  const goals = workspace.goals ?? []
  const knowledgeDocuments = workspace.knowledgeDocuments ?? []

  if (
    !areas.every(isValidArea) ||
    !lists.every(isValidTaskList) ||
    !tags.every(isValidTag) ||
    !people.every(isValidPerson) ||
    !customFields.every(isValidCustomField) ||
    !relationships.every(isValidTaskRelationship) ||
    !projectTemplates.every(isValidProjectTemplate) ||
    !taskTemplates.every(isValidTaskTemplate) ||
    !activity.every(isValidTaskActivityEntry) ||
    !automations.every(isValidAutomation) ||
    !goals.every(isValidGoal) ||
    !knowledgeDocuments.every(isValidKnowledgeDocument) ||
    !workspace.projects.every(isValidProject) ||
    !workspace.tasks.every(isValidTask)
  ) {
    throw new Error('Workspace storage is invalid')
  }

}
