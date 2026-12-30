import type {
  Automation,
  AutomationAction,
  AutomationCondition,
  AutomationTrigger,
} from './automation'
import type { PageFolder } from './page-folder'
import type { Goal, GoalTargetType } from './goal'
import type { KnowledgeDocument, KnowledgeDocumentKind } from './knowledge-document'
import type { TaskActivityEntry } from './task-activity'
import type { Area } from './area'
import type { ChecklistItem } from './checklist'
import type { TaskList } from './task-list'
import type { TaskRelationship } from './task-relationship'
import type {
  CustomFieldDefinition,
  CustomFieldFormula,
  CustomFieldOption,
  CustomFieldType,
  CustomFieldValue,
} from './custom-field'
import type { Person } from './person'
import type { Tag } from './tag'
import type { MoveDirection } from './manual-order'
import type { Project, ProjectTemplate } from './project'
import type { Task, TaskPriority, TaskRecurrenceRule, TaskStatus, TaskTemplate } from './task'

export interface WorkspaceState {
  activity?: Array<TaskActivityEntry>
  automations?: Array<Automation>
  goals?: Array<Goal>
  folders?: Array<PageFolder>
  teamPlaces?: Array<{ id: string; folder?: string }>
  filePlaces?: Array<{ id: string; folder?: string; projectId?: string }>
  knowledgeDocuments?: Array<KnowledgeDocument>
  areas?: Array<Area>
  lists?: Array<TaskList>
  tags?: Array<Tag>
  people?: Array<Person>
  customFields?: Array<CustomFieldDefinition>
  relationships?: Array<TaskRelationship>
  projects: Array<Project>
  projectTemplates?: Array<ProjectTemplate>
  taskTemplates?: Array<TaskTemplate>
  tasks: Array<Task>
}

export const emptyWorkspace: WorkspaceState = {
  areas: [],
  lists: [],
  projects: [],
  tasks: [],
}

export type WorkspaceBaseAction =
  | { type: 'folder/changed'; projectId?: string; from?: string; to?: string }
  | { type: 'page/moved'; kind: 'list' | 'page' | 'project' | 'file' | 'team'; id: string; folder?: string; projectId?: string }
  | { type: 'goal/added'; goal: Goal }
  | { type: 'goal/deleted'; goalId: string }
  | { type: 'goal/nameChanged'; goalId: string; name: string }
  | { type: 'goal/descriptionChanged'; goalId: string; description: string | null }
  | { type: 'goal/targetTypeChanged'; goalId: string; targetType: GoalTargetType }
  | { type: 'goal/valuesChanged'; goalId: string; targetValue: number; currentValue: number }
  | { type: 'goal/taskLinked'; goalId: string; taskId: string }
  | { type: 'goal/taskUnlinked'; goalId: string; taskId: string }
  | { type: 'knowledgeDocument/added'; document: KnowledgeDocument }
  | { type: 'knowledgeDocument/deleted'; documentId: string }
  | { type: 'knowledgeDocument/titleChanged'; documentId: string; title: string }
  | { type: 'knowledgeDocument/contentChanged'; documentId: string; content: string }
  | {
      type: 'knowledgeDocument/kindChanged'
      documentId: string
      kind: KnowledgeDocumentKind
    }
  | {
      type: 'knowledgeDocument/projectChanged'
      documentId: string
      projectId: string | null
    }
  | {
      type: 'knowledgeDocument/sourceOfTruthChanged'
      documentId: string
      sourceOfTruth: boolean
    }
  | { type: 'automation/added'; automation: Automation }
  | { type: 'automation/deleted'; automationId: string }
  | { type: 'automation/nameChanged'; automationId: string; name: string }
  | { type: 'automation/enabledChanged'; automationId: string; enabled: boolean }
  | { type: 'automation/triggerChanged'; automationId: string; trigger: AutomationTrigger }
  | {
      type: 'automation/conditionsChanged'
      automationId: string
      conditions: Array<AutomationCondition>
    }
  | {
      type: 'automation/actionsChanged'
      automationId: string
      actions: Array<AutomationAction>
    }
  | { type: 'area/added'; area: Area }
  | { type: 'area/deleted'; areaId: string }
  | { type: 'area/nameChanged'; areaId: string; name: string }
  | { type: 'area/moved'; areaId: string; direction: MoveDirection }
  | { type: 'customField/added'; field: CustomFieldDefinition }
  | { type: 'customField/deleted'; fieldId: string }
  | { type: 'customField/nameChanged'; fieldId: string; name: string }
  | { type: 'customField/typeChanged'; fieldId: string; nextType: CustomFieldType }
  | { type: 'customField/formulaChanged'; fieldId: string; formula: CustomFieldFormula | null }
  | { type: 'customField/optionAdded'; fieldId: string; option: CustomFieldOption }
  | { type: 'customField/optionNameChanged'; fieldId: string; optionId: string; name: string }
  | { type: 'customField/optionDeleted'; fieldId: string; optionId: string }
  | { type: 'person/added'; person: Person }
  | { type: 'person/deleted'; personId: string }
  | { type: 'person/nameChanged'; personId: string; name: string }
  | { type: 'tag/added'; tag: Tag }
  | { type: 'tag/deleted'; tagId: string }
  | { type: 'tag/nameChanged'; tagId: string; name: string }
  | { type: 'list/added'; list: TaskList }
  | { type: 'list/deleted'; listId: string }
  | { type: 'list/nameChanged'; listId: string; name: string }
  | { type: 'list/moved'; listId: string; direction: MoveDirection }
  | { type: 'list/reordered'; listId: string; targetListId: string; placement: 'before' | 'after' }
  | { type: 'relationship/added'; relationship: TaskRelationship }
  | { type: 'relationship/deleted'; relationshipId: string }
  | { type: 'projectTemplate/added'; template: ProjectTemplate }
  | { type: 'projectTemplate/deleted'; templateId: string }
  | { type: 'projectTemplate/instantiated'; project: Project; lists: Array<TaskList>; tasks: Array<Task> }
  | { type: 'taskTemplate/added'; template: TaskTemplate }
  | { type: 'taskTemplate/deleted'; templateId: string }
  | { type: 'taskTemplate/instantiated'; tasks: Array<Task> }
  | { type: 'project/added'; project: Project }
  | { type: 'project/archived'; projectId: string; archivedAt: string }
  | { type: 'project/restored'; projectId: string }
  | { type: 'project/deleted'; projectId: string }
  | { type: 'project/nameChanged'; projectId: string; name: string }
  | { type: 'project/descriptionChanged'; projectId: string; description: string | null }
  | { type: 'project/areaChanged'; projectId: string; areaId: string | null }
  | { type: 'project/moved'; projectId: string; direction: MoveDirection }
  | { type: 'project/reordered'; projectId: string; targetProjectId: string; placement: 'before' | 'after' }
  | { type: 'task/added'; task: Task }
  | { type: 'task/archived'; taskId: string; archivedAt: string }
  | { type: 'task/archivedBulk'; taskIds: Array<string>; archivedAt: string }
  | { type: 'task/restored'; taskId: string }
  | { type: 'task/restoredBulk'; taskIds: Array<string> }
  | { type: 'task/statusChanged'; taskId: string; status: TaskStatus }
  | { type: 'task/recurringCompleted'; taskId: string; occurrence: Task }
  | { type: 'task/recurrenceChanged'; taskId: string; recurrence: TaskRecurrenceRule | null }
  | { type: 'task/timeEstimateChanged'; taskId: string; estimateMinutes: number | null }
  | { type: 'task/timeTrackedManually'; taskId: string; entryId: string; minutes: number; now: string }
  | { type: 'task/timerStarted'; taskId: string; startedAt: string }
  | { type: 'task/timerStopped'; taskId: string; entryId: string; stoppedAt: string }
  | { type: 'task/timeEntryDeleted'; taskId: string; entryId: string }
  | {
      type: 'task/attachmentAdded'
      taskId: string
      attachmentId: string
      name: string
      sizeBytes: number
      mediaType?: string
      fileId?: string
      now: string
    }
  | { type: 'task/attachmentDeleted'; taskId: string; attachmentId: string }
  | { type: 'task/statusChangedBulk'; taskIds: Array<string>; status: TaskStatus }
  | { type: 'task/titleChanged'; taskId: string; title: string }
  | { type: 'task/priorityChanged'; taskId: string; priority: TaskPriority }
  | { type: 'task/priorityChangedBulk'; taskIds: Array<string>; priority: TaskPriority }
  | { type: 'task/ganttBaselineCaptured'; taskId: string; capturedAt: string }
  | { type: 'task/milestoneChanged'; taskId: string; isMilestone: boolean }
  | { type: 'task/startDateChanged'; taskId: string; startDate: string | null }
  | { type: 'task/startDateChangedBulk'; taskIds: Array<string>; startDate: string | null }
  | { type: 'task/dueDateChanged'; taskId: string; dueDate: string | null }
  | { type: 'task/dueDateChangedBulk'; taskIds: Array<string>; dueDate: string | null }
  | { type: 'task/descriptionChanged'; taskId: string; description: string | null }
  | { type: 'task/projectChanged'; taskId: string; projectId: string }
  | { type: 'task/projectChangedBulk'; taskIds: Array<string>; projectId: string }
  | { type: 'task/listChanged'; taskId: string; listId: string | null }
  | { type: 'task/listChangedBulk'; taskIds: Array<string>; listId: string | null }
  | { type: 'task/moved'; taskId: string; direction: MoveDirection }
  | { type: 'task/reordered'; taskId: string; targetTaskId: string; placement: 'before' | 'after' }
  | { type: 'task/customFieldValueChanged'; taskId: string; fieldId: string; value: CustomFieldValue | null }
  | { type: 'task/customFieldValueChangedBulk'; taskIds: Array<string>; fieldId: string; value: CustomFieldValue | null }
  | { type: 'task/assigneeAdded'; taskId: string; personId: string }
  | { type: 'task/assigneeRemoved'; taskId: string; personId: string }
  | { type: 'task/assigneeChangedBulk'; taskIds: Array<string>; personId: string; assigned: boolean }
  | { type: 'task/tagAdded'; taskId: string; tagId: string }
  | { type: 'task/tagRemoved'; taskId: string; tagId: string }
  | { type: 'task/tagChangedBulk'; taskIds: Array<string>; tagId: string; assigned: boolean }
  | { type: 'task/checklistItemAdded'; taskId: string; item: ChecklistItem }
  | { type: 'task/checklistItemTextChanged'; taskId: string; itemId: string; text: string }
  | { type: 'task/checklistItemCompletedChanged'; taskId: string; itemId: string; completed: boolean }
  | { type: 'task/checklistItemDeleted'; taskId: string; itemId: string }
  | { type: 'task/checklistItemMoved'; taskId: string; itemId: string; direction: MoveDirection }
  | { type: 'task/deleted'; taskId: string }
  | { type: 'task/deletedBulk'; taskIds: Array<string> }

export type ActivityTrackableWorkspaceAction = Extract<
  WorkspaceBaseAction,
  {
    type:
      | 'projectTemplate/instantiated'
      | 'taskTemplate/instantiated'
      | 'project/deleted'
      | 'task/added'
      | 'task/archived'
      | 'task/archivedBulk'
      | 'task/restored'
      | 'task/restoredBulk'
      | 'task/statusChanged'
      | 'task/recurringCompleted'
      | 'task/statusChangedBulk'
      | 'task/titleChanged'
      | 'task/priorityChanged'
      | 'task/priorityChangedBulk'
      | 'task/startDateChanged'
      | 'task/startDateChangedBulk'
      | 'task/dueDateChanged'
      | 'task/dueDateChangedBulk'
      | 'task/projectChanged'
      | 'task/projectChangedBulk'
      | 'task/listChanged'
      | 'task/listChangedBulk'
      | 'task/deleted'
      | 'task/deletedBulk'
  }
>

export type WorkspaceAction =
  | WorkspaceBaseAction
  | {
      type: 'workspace/taskActivityTracked'
      occurredAt: string
      action: ActivityTrackableWorkspaceAction
    }
  | {
      type: 'workspace/editCommitted'
      workspace: WorkspaceState
    }
