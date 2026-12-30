import type { WorkspaceState } from '../domain/workspace'
import type { createChecklistItem } from '../domain/checklist'
import type { createKnowledgeDocument, KnowledgeDocumentKind } from '../domain/knowledge-document'
import type { createCustomField, CustomFieldFormula, CustomFieldOption, CustomFieldType, CustomFieldValue } from '../domain/custom-field'
import type { createArea } from '../domain/area'
import type { createProject, createProjectTemplate } from '../domain/project'
import type { createPerson } from '../domain/person'
import type { createTaskList } from '../domain/task-list'
import type { createTaskRelationship, TaskRelationshipType } from '../domain/task-relationship'
import type { createTag } from '../domain/tag'
import type { createSubtask, createTask, duplicateTask as duplicateTaskDomain, createTaskTemplate, TaskAttachmentInput, TaskPriority, TaskRecurrenceRule, TaskStatus } from '../domain/task'
import type { MoveDirection } from '../domain/manual-order'
import type { TaskStatusTransition } from './task-status-transition'

export interface WorkspaceRuntime {
  nextId(): string
  now(): string
}

export interface WorkspaceCommands {
  finishPublication(expected: WorkspaceState, path: string, localCopy: string | undefined, shortcut: string): void
  addFolder(projectId: string | undefined, path: string): void
  changeFolder(projectId: string | undefined, path: string, destination?: string): void
  movePage(kind: 'list' | 'page' | 'project' | 'file' | 'team', id: string, folder?: string, projectId?: string): void
  addKnowledgeDocument(
    title: string,
    input: {
      folder?: string
      kind: KnowledgeDocumentKind
      content: string
      projectId?: string
      sourceOfTruth?: boolean
    },
  ): ReturnType<typeof createKnowledgeDocument>
  renameKnowledgeDocument(documentId: string, title: string): void
  changeKnowledgeDocumentContent(documentId: string, content: string): void
  changeKnowledgeDocumentKind(documentId: string, kind: KnowledgeDocumentKind): void
  changeKnowledgeDocumentSourceOfTruth(
    documentId: string,
    sourceOfTruth: boolean,
  ): void
  changeKnowledgeDocumentProject(
    documentId: string,
    projectId: string | null,
  ): void
  deleteKnowledgeDocument(documentId: string): void
  addTaskRelationship(type: TaskRelationshipType, sourceTaskId: string, targetTaskId: string): ReturnType<typeof createTaskRelationship>
  deleteTaskRelationship(relationshipId: string): void
  addCustomField(name: string, type: CustomFieldType): ReturnType<typeof createCustomField>
  renameCustomField(fieldId: string, name: string): void
  changeCustomFieldType(fieldId: string, nextType: CustomFieldType): void
  deleteCustomField(fieldId: string): void
  configureCustomFieldFormula(fieldId: string, formula: CustomFieldFormula | null): void
  addCustomFieldOption(fieldId: string, name: string): CustomFieldOption
  renameCustomFieldOption(fieldId: string, optionId: string, name: string): void
  deleteCustomFieldOption(fieldId: string, optionId: string): void
  changeTaskCustomFieldValue(taskId: string, fieldId: string, value: CustomFieldValue | null): void
  changeTasksCustomFieldValue(taskIds: Array<string>, fieldId: string, value: CustomFieldValue | null): void
  addPerson(name: string): ReturnType<typeof createPerson>
  renamePerson(personId: string, name: string): void
  deletePerson(personId: string): void
  assignTaskAssignee(taskId: string, personId: string): void
  removeTaskAssignee(taskId: string, personId: string): void
  changeTasksAssignee(taskIds: Array<string>, personId: string, assigned: boolean): void
  addTag(name: string): ReturnType<typeof createTag>
  renameTag(tagId: string, name: string): void
  deleteTag(tagId: string): void
  assignTaskTag(taskId: string, tagId: string): void
  removeTaskTag(taskId: string, tagId: string): void
  changeTasksTag(taskIds: Array<string>, tagId: string, assigned: boolean): void
  addArea(name: string): ReturnType<typeof createArea>
  renameArea(areaId: string, name: string): void
  deleteArea(areaId: string): void
  moveArea(areaId: string, direction: MoveDirection): void
  changeProjectArea(projectId: string, areaId: string | null): void
  addTaskList(projectId: string, name: string, folder?: string): ReturnType<typeof createTaskList>
  renameTaskList(listId: string, name: string): void
  deleteTaskList(listId: string): void
  moveTaskList(listId: string, direction: MoveDirection): void
  moveTaskListBefore(listId: string, targetListId: string): void
  moveTaskListAfter(listId: string, targetListId: string): void
  changeTaskList(taskId: string, listId: string | null): void
  changeTasksList(taskIds: Array<string>, listId: string | null): void
  addChecklistItem(taskId: string, text: string): ReturnType<typeof createChecklistItem>
  renameChecklistItem(taskId: string, itemId: string, text: string): void
  changeChecklistItemCompleted(taskId: string, itemId: string, completed: boolean): void
  deleteChecklistItem(taskId: string, itemId: string): void
  moveChecklistItem(taskId: string, itemId: string, direction: MoveDirection): void
  moveProject(projectId: string, direction: MoveDirection): void
  moveProjectBefore(projectId: string, targetProjectId: string): void
  moveProjectAfter(projectId: string, targetProjectId: string): void
  addProject(name: string, folder?: string): ReturnType<typeof createProject>
  saveProjectTemplate(projectId: string, name: string): ReturnType<typeof createProjectTemplate>
  createProjectFromTemplate(templateId: string): ReturnType<typeof createProject>
  deleteProjectTemplate(templateId: string): void
  saveTaskTemplate(taskId: string, name: string): ReturnType<typeof createTaskTemplate>
  createTaskFromTemplate(templateId: string, projectId: string, listId?: string): ReturnType<typeof createTask>
  deleteTaskTemplate(templateId: string): void
  addTask(projectId: string, title: string, listId?: string): ReturnType<typeof createTask>
  addSubtask(parentTaskId: string, title: string): ReturnType<typeof createSubtask>
  duplicateTask(taskId: string): ReturnType<typeof duplicateTaskDomain>
  archiveTask(taskId: string): void
  archiveTasks(taskIds: Array<string>): void
  restoreTask(taskId: string): void
  restoreTasks(taskIds: Array<string>): void
  archiveProject(projectId: string): void
  restoreProject(projectId: string): void
  renameProject(projectId: string, name: string): void
  changeProjectDescription(projectId: string, description: string | null): void
  renameTask(taskId: string, title: string): void
  changeTaskStatus(taskId: string, status: TaskStatus): TaskStatusTransition | undefined
  changeTaskRecurrence(taskId: string, recurrence: TaskRecurrenceRule | null): void
  changeTaskTimeEstimate(taskId: string, estimateMinutes: number | null): void
  addTaskTrackedMinutes(taskId: string, minutes: number): void
  startTaskTimer(taskId: string): void
  stopTaskTimer(taskId: string): void
  deleteTaskTimeEntry(taskId: string, entryId: string): void
  addTaskAttachment(
    taskId: string,
    input: TaskAttachmentInput,
  ): void
  deleteTaskAttachment(taskId: string, attachmentId: string): void
  changeTasksStatus(taskIds: Array<string>, status: TaskStatus): void
  changeTaskPriority(taskId: string, priority: TaskPriority): void
  changeTasksPriority(taskIds: Array<string>, priority: TaskPriority): void
  changeTaskStartDate(taskId: string, startDate: string | null): void
  changeTasksStartDate(taskIds: Array<string>, startDate: string | null): void
  changeTaskDueDate(taskId: string, dueDate: string | null): void
  changeTasksDueDate(taskIds: Array<string>, dueDate: string | null): void
  captureTaskGanttBaseline(taskId: string): void
  changeTaskMilestone(taskId: string, isMilestone: boolean): void
  changeTaskGanttSchedule(taskId: string, startDate: string, dueDate: string): void
  changeTaskDescription(taskId: string, description: string | null): void
  changeTaskProject(taskId: string, projectId: string): void
  changeTasksProject(taskIds: Array<string>, projectId: string): void
  moveTask(taskId: string, direction: MoveDirection): void
  moveTaskBefore(taskId: string, targetTaskId: string): void
  moveTaskAfter(taskId: string, targetTaskId: string): void
  deleteTask(taskId: string): void
  deleteTasks(taskIds: Array<string>): void
  deleteProject(projectId: string): void
}
