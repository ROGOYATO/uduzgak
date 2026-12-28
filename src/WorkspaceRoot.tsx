import { useState, useSyncExternalStore } from 'react'

import { sameScope } from './domain/workspace-task-lifecycle-reducer'
import { App } from './App'
import { WorkspaceSectionNavigation } from './WorkspaceSectionNavigation'
import { AutomationPanel } from './AutomationPanel'
import { WorkspaceSupplementalPanels } from './WorkspaceSupplementalPanels'
import type { WorkspaceCommands } from './application/workspace-commands'
import { executeWorkspaceCommand } from './application/guarded-workspace-commands'
import type { WorkspaceState } from './domain/workspace'
import type { WorkspaceStore } from './application/workspace-store'
import { deriveDashboardViewModel } from './domain/dashboard'
import { deriveWorkspaceReportingSnapshot } from './domain/reporting'
import type { ViewPreferences } from './domain/view-preferences'

function localReportDate(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export interface WorkspaceRootProps {
  store: WorkspaceStore
  commands: WorkspaceCommands
  initialViewPreferences?: ViewPreferences
  onViewPreferencesChange?: (preferences: ViewPreferences) => void
  dashboardReportDate?: string
  hasDataSettings?: boolean
}

export function WorkspaceRoot({
  store,
  commands,
  initialViewPreferences,
  onViewPreferencesChange,
  dashboardReportDate,
  hasDataSettings = false,
}: WorkspaceRootProps) {
  const state = useSyncExternalStore(
    store.subscribe,
    store.getState,
    store.getState,
  )
  const [orderUndo, setOrderUndo] = useState<{ available: () => boolean; restore: () => boolean }>()
  const { error: commandError, setError: setCommandError, runAction } = useWorkspaceAction()
  const reportDate = dashboardReportDate ?? localReportDate()
  const dashboard = deriveDashboardViewModel(
    deriveWorkspaceReportingSnapshot(state, reportDate),
  )

  function reorder(id: string, action: () => void) {
    const before = store.getState()
    const source = before.tasks.find(task => task.id === id)
    if (!source) {return false}
    const siblings = before.tasks.filter(task => sameScope(task, source))
    const position = siblings.indexOf(source)
    const next = siblings[position + 1]
    const previous = siblings[position - 1]
    if (!runAction(action)) {return false}
    const after = store.getState()
    if (after.tasks.findIndex(task => task.id === id) === before.tasks.indexOf(source)) {
      setOrderUndo(undefined)
      return true
    }
    const available = () => store.getState() === after
    setOrderUndo({
      available,
      restore() {
        if (!available()) {return false}
        if (next) {return runAction(() => commands.moveTaskBefore(id, next.id))}
        return !!previous && runAction(() => commands.moveTaskAfter(id, previous.id))
      },
    })
    return true
  }

  return (
    <>
      {commandError ? <p role="alert">{commandError}</p> : null}
      <WorkspaceSectionNavigation hasDataSettings={hasDataSettings} />
      <App
        automationSettings={<AutomationSettings state={state} commands={commands} />}
        state={state}
        onUndoOrder={orderUndo?.available() ? orderUndo.restore : undefined}
        initialViewPreferences={initialViewPreferences}
        onViewPreferencesChange={onViewPreferencesChange}
        onCreateTaskRelationship={(type, sourceTaskId, targetTaskId) => runAction(() => commands.addTaskRelationship(type, sourceTaskId, targetTaskId))}
        onDeleteTaskRelationship={(relationshipId) => runAction(() => commands.deleteTaskRelationship(relationshipId))}
        onCreateCustomField={(name, type) => runAction(() => commands.addCustomField(name, type))}
        onRenameCustomField={(fieldId, name) => runAction(() => commands.renameCustomField(fieldId, name))}
        onChangeCustomFieldType={(fieldId, nextType) => runAction(() => commands.changeCustomFieldType(fieldId, nextType))}
        onDeleteCustomField={(fieldId) => runAction(() => commands.deleteCustomField(fieldId))}
        onConfigureCustomFieldFormula={(fieldId, formula) => runAction(() => commands.configureCustomFieldFormula(fieldId, formula))}
        onAddCustomFieldOption={(fieldId, name) => runAction(() => commands.addCustomFieldOption(fieldId, name))}
        onRenameCustomFieldOption={(fieldId, optionId, name) => runAction(() => commands.renameCustomFieldOption(fieldId, optionId, name))}
        onDeleteCustomFieldOption={(fieldId, optionId) => runAction(() => commands.deleteCustomFieldOption(fieldId, optionId))}
        onChangeTaskCustomFieldValue={(taskId, fieldId, value) => runAction(() => commands.changeTaskCustomFieldValue(taskId, fieldId, value))}
        onChangeTasksCustomFieldValue={(taskIds, fieldId, value) => runAction(() => commands.changeTasksCustomFieldValue(taskIds, fieldId, value))}
        onCreatePerson={(name) => runAction(() => commands.addPerson(name))}
        onRenamePerson={(personId, name) => runAction(() => commands.renamePerson(personId, name))}
        onDeletePerson={(personId) => runAction(() => commands.deletePerson(personId))}
        onChangeTaskAssignee={(taskId, personId, assigned) => runAction(() => assigned ? commands.assignTaskAssignee(taskId, personId) : commands.removeTaskAssignee(taskId, personId))}
        onChangeTasksAssignee={(taskIds, personId, assigned) => runAction(() => commands.changeTasksAssignee(taskIds, personId, assigned))}
        onCreateTag={(name) => runAction(() => commands.addTag(name))}
        onRenameTag={(tagId, name) => runAction(() => commands.renameTag(tagId, name))}
        onDeleteTag={(tagId) => runAction(() => commands.deleteTag(tagId))}
        onChangeTaskTag={(taskId, tagId, assigned) => runAction(() => assigned ? commands.assignTaskTag(taskId, tagId) : commands.removeTaskTag(taskId, tagId))}
        onChangeTasksTag={(taskIds, tagId, assigned) => runAction(() => commands.changeTasksTag(taskIds, tagId, assigned))}
        onCreateArea={(name) => runAction(() => commands.addArea(name))}
        onRenameArea={(areaId, name) => runAction(() => commands.renameArea(areaId, name))}
        onDeleteArea={(areaId) => runAction(() => commands.deleteArea(areaId))}
        onMoveArea={(areaId, direction) => runAction(() => commands.moveArea(areaId, direction))}
        onChangeProjectArea={(projectId, areaId) => runAction(() => commands.changeProjectArea(projectId, areaId))}
        onCreateTaskList={(projectId, name) => runAction(() => commands.addTaskList(projectId, name))}
        onRenameTaskList={(listId, name) => runAction(() => commands.renameTaskList(listId, name))}
        onDeleteTaskList={(listId) => runAction(() => commands.deleteTaskList(listId))}
        onMoveTaskList={(listId, direction) => runAction(() => commands.moveTaskList(listId, direction))}
        onMoveTaskListBefore={(listId, targetListId) => runAction(() => commands.moveTaskListBefore(listId, targetListId))}
        onMoveTaskListAfter={(listId, targetListId) => runAction(() => commands.moveTaskListAfter(listId, targetListId))}
        onChangeTaskList={(taskId, listId) => runAction(() => commands.changeTaskList(taskId, listId))}
        onChangeTasksList={(taskIds, listId) => runAction(() => commands.changeTasksList(taskIds, listId))}
        onAddChecklistItem={(taskId, text) => runAction(() => commands.addChecklistItem(taskId, text))}
        onRenameChecklistItem={(taskId, itemId, text) => runAction(() => commands.renameChecklistItem(taskId, itemId, text))}
        onChangeChecklistItemCompleted={(taskId, itemId, completed) => runAction(() => commands.changeChecklistItemCompleted(taskId, itemId, completed))}
        onDeleteChecklistItem={(taskId, itemId) => runAction(() => commands.deleteChecklistItem(taskId, itemId))}
        onMoveChecklistItem={(taskId, itemId, direction) => runAction(() => commands.moveChecklistItem(taskId, itemId, direction))}
        onMoveProject={(projectId, direction) => runAction(() => commands.moveProject(projectId, direction))}
        onMoveProjectBefore={(projectId, targetProjectId) => runAction(() => commands.moveProjectBefore(projectId, targetProjectId))}
        onMoveProjectAfter={(projectId, targetProjectId) => runAction(() => commands.moveProjectAfter(projectId, targetProjectId))}
        onCreateProject={(name) => runAction(() => commands.addProject(name))}
        onSaveProjectTemplate={(projectId, name) => runAction(() => commands.saveProjectTemplate(projectId, name))}
        onCreateProjectFromTemplate={(templateId) => runAction(() => commands.createProjectFromTemplate(templateId))}
        onDeleteProjectTemplate={(templateId) => runAction(() => commands.deleteProjectTemplate(templateId))}
        onSaveTaskTemplate={(taskId, name) => runAction(() => commands.saveTaskTemplate(taskId, name))}
        onCreateTaskFromTemplate={(templateId, projectId, listId) => runAction(() => commands.createTaskFromTemplate(templateId, projectId, listId))}
        onDeleteTaskTemplate={(templateId) => runAction(() => commands.deleteTaskTemplate(templateId))}
        onArchiveProject={(projectId) => runAction(() => commands.archiveProject(projectId))}
        onRestoreProject={(projectId) => runAction(() => commands.restoreProject(projectId))}
        onRenameProject={(projectId, name) => runAction(() => commands.renameProject(projectId, name))}
        onChangeProjectDescription={(projectId, description) => runAction(() => commands.changeProjectDescription(projectId, description))}
        onCreateTask={(projectId, title, listId) => runAction(() => commands.addTask(projectId, title, listId))}
        onCreateSubtask={(parentTaskId, title) => runAction(() => commands.addSubtask(parentTaskId, title))}
        onDuplicateTask={(taskId) => runAction(() => commands.duplicateTask(taskId))}
        onArchiveTask={(taskId) => runAction(() => commands.archiveTask(taskId))}
        onArchiveTasks={(taskIds) => runAction(() => commands.archiveTasks(taskIds))}
        onRestoreTask={(taskId) => runAction(() => commands.restoreTask(taskId))}
        onRestoreTasks={(taskIds) => runAction(() => commands.restoreTasks(taskIds))}
        onDeleteProject={(projectId) => runAction(() => commands.deleteProject(projectId))}
        onRenameTask={(taskId, title) => runAction(() => commands.renameTask(taskId, title))}
        onDeleteTask={(taskId) => runAction(() => commands.deleteTask(taskId))}
        onDeleteTasks={(taskIds) => runAction(() => commands.deleteTasks(taskIds))}
        onMoveTask={(taskId, direction) => reorder(taskId, () => commands.moveTask(taskId, direction))}
        onMoveTaskBefore={(taskId, targetTaskId) => reorder(taskId, () => commands.moveTaskBefore(taskId, targetTaskId))}
        onMoveTaskAfter={(taskId, targetTaskId) => reorder(taskId, () => commands.moveTaskAfter(taskId, targetTaskId))}
        onChangeTaskStatus={(taskId, status) => {
          const result = executeWorkspaceCommand(() => commands.changeTaskStatus(taskId, status), setCommandError)
          return result.ok ? result.value : undefined
        }}
        onChangeTaskRecurrence={(taskId, recurrence) => runAction(() => commands.changeTaskRecurrence(taskId, recurrence))}
        onChangeTaskTimeEstimate={(taskId, estimateMinutes) => runAction(() => commands.changeTaskTimeEstimate(taskId, estimateMinutes))}
        onAddTaskTrackedMinutes={(taskId, minutes) => runAction(() => commands.addTaskTrackedMinutes(taskId, minutes))}
        onStartTaskTimer={(taskId) => runAction(() => commands.startTaskTimer(taskId))}
        onStopTaskTimer={(taskId) => runAction(() => commands.stopTaskTimer(taskId))}
        onDeleteTaskTimeEntry={(taskId, entryId) => runAction(() => commands.deleteTaskTimeEntry(taskId, entryId))}
        onAddTaskAttachment={(taskId, input) => runAction(() => commands.addTaskAttachment(taskId, input))}
        onDeleteTaskAttachment={(taskId, attachmentId) => runAction(() => commands.deleteTaskAttachment(taskId, attachmentId))}
        onChangeTasksStatus={(taskIds, status) => runAction(() => commands.changeTasksStatus(taskIds, status))}
        onChangeTaskPriority={(taskId, priority) => runAction(() => commands.changeTaskPriority(taskId, priority))}
        onChangeTasksPriority={(taskIds, priority) => runAction(() => commands.changeTasksPriority(taskIds, priority))}
        onChangeTaskStartDate={(taskId, startDate) => runAction(() => commands.changeTaskStartDate(taskId, startDate))}
        onChangeTasksStartDate={(taskIds, startDate) => runAction(() => commands.changeTasksStartDate(taskIds, startDate))}
        onChangeTaskDueDate={(taskId, dueDate) => runAction(() => commands.changeTaskDueDate(taskId, dueDate))}
        onChangeTasksDueDate={(taskIds, dueDate) => runAction(() => commands.changeTasksDueDate(taskIds, dueDate))}
        onChangeTaskMilestone={(taskId, isMilestone) => runAction(() => commands.changeTaskMilestone(taskId, isMilestone))}
        onCaptureTaskGanttBaseline={(taskId) => runAction(() => commands.captureTaskGanttBaseline(taskId))}
        onChangeTaskGanttSchedule={(taskId, startDate, dueDate) => runAction(() => commands.changeTaskGanttSchedule(taskId, startDate, dueDate))}
        onChangeTaskDescription={(taskId, description) => runAction(() => commands.changeTaskDescription(taskId, description))}
        onChangeTaskProject={(taskId, projectId) => runAction(() => commands.changeTaskProject(taskId, projectId))}
        onChangeTasksProject={(taskIds, projectId) => runAction(() => commands.changeTasksProject(taskIds, projectId))}
      />
      <div role="main" className="workspace-secondary">
        <WorkspaceSupplementalPanels reportDate={reportDate} state={state} dashboard={dashboard} commands={commands} runAction={runAction} />
      </div>
    </>
  )
}

function useWorkspaceAction() {
  const [error, setError] = useState<string | null>(null)
  function runAction<T>(action: () => T): boolean {
    return executeWorkspaceCommand(action, setError).ok
  }
  return { error, setError, runAction }
}

function AutomationSettings({ state, commands }: { state: WorkspaceState, commands: WorkspaceCommands }) {
  const { error, runAction } = useWorkspaceAction()
  return (
    <>
      {error && <p role="alert">{error}</p>}
      <AutomationPanel
        state={state}
        onAddAutomation={(name, input) => runAction(() => commands.addAutomation(name, input))}
        onRenameAutomation={(automationId, name) => runAction(() => commands.renameAutomation(automationId, name))}
        onSetAutomationEnabled={(automationId, enabled) => runAction(() => commands.setAutomationEnabled(automationId, enabled))}
        onChangeAutomationTrigger={(automationId, trigger) => runAction(() => commands.changeAutomationTrigger(automationId, trigger))}
        onChangeAutomationConditions={(automationId, conditions) => runAction(() => commands.changeAutomationConditions(automationId, conditions))}
        onChangeAutomationActions={(automationId, actions) => runAction(() => commands.changeAutomationActions(automationId, actions))}
        onDeleteAutomation={(automationId) => runAction(() => commands.deleteAutomation(automationId))}
      />
    </>
  )
}
