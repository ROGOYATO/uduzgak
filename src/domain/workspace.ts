import { changeFolder, inFolder } from './page-folder'
import { deriveTaskActivityEntries } from './task-activity'
import type { WorkspaceState, WorkspaceAction } from './workspace-model'
import { reduceCollections } from './workspace-collections-reducer'
import { reduceStructure } from './workspace-structure-reducer'
import { reduceTaskLifecycle } from './workspace-task-lifecycle-reducer'
import { reduceTaskDetails } from './workspace-task-details-reducer'

export * from './workspace-model'
export { deriveTaskActivityEntries, describeTaskActivityEntry } from './task-activity'

export function workspaceReducer(
  state: WorkspaceState,
  action: WorkspaceAction,
): WorkspaceState {
  if (action.type === 'workspace/editCommitted') {
    return action.workspace
  }

  if (action.type === 'workspace/taskActivityTracked') {
    const next = workspaceReducer(state, action.action)
    const entries = deriveTaskActivityEntries(
      state,
      next,
      action.action,
      action.occurredAt,
    )

    if (entries.length === 0) {
      return next
    }

    return {
      ...next,
      activity: [...(state.activity ?? []), ...entries],
    }
  }

  switch (action.type) {
    case 'folder/changed':
      return changeFolder(state, action.projectId, action.from, action.to)
    case 'page/moved': {
      const { kind, id, folder } = action
      if (kind === 'project') {
        return { ...state, projects: state.projects.map(project => project.id === id ? inFolder(project, folder) : project) }
      }
      if (kind === 'team') {
        const places = (state.teamPlaces ?? []).filter(place => place.id !== id)
        if (folder) {places.push(inFolder({ id, folder }, folder))}
        return { ...state, teamPlaces: places }
      }
      if (kind === 'file') {
        const places = (state.filePlaces ?? []).filter(place => place.id !== id)
        if (action.projectId && !state.projects.some(project => project.id === action.projectId)) {throw new Error('Project not found.')}
        if (action.projectId || folder) {places.push(inFolder({ id, projectId: action.projectId, folder }, folder))}
        return { ...state, filePlaces: places }
      }
      if (kind === 'list') {return { ...state, lists: state.lists?.map(item => item.id === id ? inFolder(item, folder) : item) }}
      return { ...state, knowledgeDocuments: state.knowledgeDocuments?.map(item => item.id === id ? inFolder(item, folder) : item) }
    }
    case 'knowledgeDocument/added':
    case 'knowledgeDocument/titleChanged':
    case 'knowledgeDocument/contentChanged':
    case 'knowledgeDocument/kindChanged':
    case 'knowledgeDocument/projectChanged':
    case 'knowledgeDocument/sourceOfTruthChanged':
    case 'knowledgeDocument/deleted':
    case 'automation/added':
    case 'automation/nameChanged':
    case 'automation/enabledChanged':
    case 'automation/triggerChanged':
    case 'automation/conditionsChanged':
    case 'automation/actionsChanged':
    case 'automation/deleted':
    case 'goal/added':
    case 'goal/nameChanged':
    case 'goal/descriptionChanged':
    case 'goal/targetTypeChanged':
    case 'goal/valuesChanged':
    case 'goal/taskLinked':
    case 'goal/taskUnlinked':
    case 'goal/deleted':
    case 'area/added':
    case 'area/nameChanged':
    case 'area/moved':
    case 'area/deleted':
    case 'customField/added':
    case 'customField/nameChanged':
    case 'customField/typeChanged':
    case 'customField/formulaChanged':
    case 'customField/optionAdded':
    case 'customField/optionNameChanged':
    case 'customField/optionDeleted':
    case 'customField/deleted':
    case 'person/added':
    case 'person/nameChanged':
    case 'person/deleted':
    case 'tag/added':
    case 'tag/nameChanged':
    case 'tag/deleted':
      return reduceCollections(state, action)

    case 'list/added':
    case 'list/nameChanged':
    case 'list/moved':
    case 'list/reordered':
    case 'list/deleted':
    case 'relationship/added':
    case 'relationship/deleted':
    case 'projectTemplate/added':
    case 'projectTemplate/deleted':
    case 'projectTemplate/instantiated':
    case 'taskTemplate/added':
    case 'taskTemplate/deleted':
    case 'taskTemplate/instantiated':
    case 'project/added':
    case 'project/archived':
    case 'project/restored':
    case 'project/nameChanged':
    case 'project/descriptionChanged':
    case 'project/areaChanged':
    case 'project/moved':
    case 'project/reordered':
    case 'project/deleted':
      return reduceStructure(state, action)

    case 'task/added':
    case 'task/archived':
    case 'task/archivedBulk':
    case 'task/restored':
    case 'task/restoredBulk':
    case 'task/statusChanged':
    case 'task/recurringCompleted':
    case 'task/recurrenceChanged':
    case 'task/timeEstimateChanged':
    case 'task/timeTrackedManually':
    case 'task/timerStarted':
    case 'task/timerStopped':
    case 'task/timeEntryDeleted':
    case 'task/attachmentAdded':
    case 'task/attachmentDeleted':
    case 'task/statusChangedBulk':
    case 'task/titleChanged':
    case 'task/priorityChanged':
    case 'task/priorityChangedBulk':
    case 'task/ganttBaselineCaptured':
    case 'task/milestoneChanged':
    case 'task/startDateChanged':
    case 'task/startDateChangedBulk':
    case 'task/dueDateChanged':
    case 'task/dueDateChangedBulk':
    case 'task/descriptionChanged':
    case 'task/projectChanged':
    case 'task/projectChangedBulk':
    case 'task/listChanged':
    case 'task/listChangedBulk':
    case 'task/moved':
    case 'task/reordered':
      return reduceTaskLifecycle(state, action)

    case 'task/customFieldValueChanged':
    case 'task/customFieldValueChangedBulk':
    case 'task/assigneeAdded':
    case 'task/assigneeRemoved':
    case 'task/assigneeChangedBulk':
    case 'task/tagAdded':
    case 'task/tagRemoved':
    case 'task/tagChangedBulk':
    case 'task/checklistItemAdded':
    case 'task/checklistItemTextChanged':
    case 'task/checklistItemCompletedChanged':
    case 'task/checklistItemMoved':
    case 'task/checklistItemDeleted':
    case 'task/deleted':
    case 'task/deletedBulk':
      return reduceTaskDetails(state, action)

  }
}
