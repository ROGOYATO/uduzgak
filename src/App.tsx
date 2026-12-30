import { folderIndex } from './domain/page-folder'
import { ItemActions } from './ItemActions'
import type { Editor, Organize } from './ItemActions'
import { pagePath } from './PageTree'
import { Pages, NewItem } from './Pages'
import type { PageCommands } from './Pages'
import { FileDialog, useLocalFiles } from './Files'
import { Team } from './Team'
import { SharedFolderForm } from './TeamDirectory'
import { FolderPeople } from './FolderPeople'
import { ItemPopover } from './ItemPopover'
import { JoinTeam, useTeams } from './TeamAccount'
import { projectColorValue } from './domain/project-color'
import { WorkflowControls } from './WorkflowBoard'
import { FirstStep } from './FirstStep'
import { WorkspaceIcon, taskIconMasks } from './WorkspaceIcon'
import { ProjectHeading, ProjectTaskView } from './ProjectTaskView'
import { GanttScheduleEditor } from './GanttScheduleEditor'
import { TaskViewToolbar } from './TaskViewToolbar'
import { TaskQuickFields, TaskWorkItemControls } from './TaskWorkItem'
import type { TaskWorkItemCommands } from './TaskWorkItem'
import { WorkspaceProjectManagement } from './WorkspaceProjectManagement'
import type { ProjectManagementCommands } from './WorkspaceProjectManagement'
import { TaskDetailPanel } from './TaskDetailPanel'
import type { TaskDetailCommands } from './TaskDetailPanel'
import { WorkspaceTemplates } from './WorkspaceTemplates'
import type { WorkspaceTemplateCommands } from './WorkspaceTemplates'
import { ProjectCreator, TaskCreator, useWorkspaceHierarchyEditing } from './WorkspaceHierarchyEditing'
import type { WorkspaceHierarchyCommands } from './WorkspaceHierarchyEditing'
import { useTaskCustomFieldEditing } from './TaskCustomFieldEditing'
import type { TaskCustomFieldCommands } from './TaskCustomFieldEditing'
import { useTaskTimeEditing } from './TaskTimeEditing'
import type { TaskTimeCommands } from './TaskTimeEditing'
import { useTaskChecklistEditing } from './TaskChecklistEditing'
import type { TaskChecklistCommands } from './TaskChecklistEditing'
import { BulkTaskActions } from './BulkTaskActions'
import type { BulkTaskCommands } from './BulkTaskActions'
import { useTaskViewPreferences } from './useTaskViewPreferences'
import { useTaskBulkSelection } from './useTaskBulkSelection'
import { BoardStatusFeedback, useBoardStatusInteraction } from './BoardStatusInteraction'
import type { TaskStatusTransition } from './application/task-status-transition'
import { WorkspaceMetadataPanels } from './WorkspaceMetadataPanels'
import type { WorkspaceMetadataCommands } from './WorkspaceMetadataPanels'
import { useTaskTextEditing } from './TaskTextEditing'
import { ShortcutGuide, useWorkspaceShortcuts, WorkspaceDialog } from './WorkspaceShortcuts'
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { GanttViewControls } from './GanttViewControls'
import { returnToTasks, WorkspaceSectionNavigation } from './WorkspaceSectionNavigation'
import { WorkspaceProjectNavigation, WorkspaceProjectPicker } from './WorkspaceProjectNavigation'
import { useGanttInteraction } from './GanttInteraction'
import { TaskPager } from './TaskPager'
import { useTaskPage } from './useTaskPage'
import { deriveWorkspaceTaskIndex } from './domain/workspace-task-view-index'
import { summarizeTasks } from './domain/task-summary'
import { collectTaskSubtreeIds } from './domain/task-hierarchy'
import { useTaskRelationshipEditing } from './TaskRelationshipEditing'
import type { TaskRelationshipCommands } from './TaskRelationshipEditing'
import { createDefaultViewPreferences } from './domain/view-preferences'
import type { ViewPreferences } from './domain/view-preferences'
import type { Task, TaskStatus } from './domain/task'
import { ActivityHistory } from './ActivityHistory'
import { emptyWorkspace } from './domain/workspace'
import type { WorkspaceState } from './domain/workspace'

export interface AppProps extends TaskWorkItemCommands, ProjectManagementCommands, TaskDetailCommands, TaskRelationshipCommands, WorkspaceTemplateCommands, WorkspaceHierarchyCommands, TaskCustomFieldCommands, BulkTaskCommands, TaskTimeCommands, TaskChecklistCommands, WorkspaceMetadataCommands {
  pageCommands?: PageCommands
  hasDataSettings?: boolean
  onUndoOrder?: () => boolean
  state?: WorkspaceState
  onRestoreProject?: (projectId: string) => void | boolean
  onRestoreTask?: (taskId: string) => void | boolean
  onRestoreTasks?: (taskIds: Array<string>) => void | boolean
  onRenameTask?: (taskId: string, title: string) => void | boolean
  onChangeTaskStatus?: (taskId: string, status: TaskStatus) => TaskStatusTransition | undefined
  onChangeTaskMilestone?: (taskId: string, isMilestone: boolean) => void | boolean
  onCaptureTaskGanttBaseline?: (taskId: string) => void | boolean
  onChangeTaskGanttSchedule?: (taskId: string, startDate: string, dueDate: string) => void | boolean
  onChangeTaskDescription?: (taskId: string, description: string | null) => void | boolean
  initialViewPreferences?: ViewPreferences
  onViewPreferencesChange?: (preferences: ViewPreferences) => void
}

export function App({
  state = emptyWorkspace,
  pageCommands,
  hasDataSettings,
  onUndoOrder,
  onCreateTaskRelationship,
  onDeleteTaskRelationship,
  onCreateCustomField,
  onRenameCustomField,
  onChangeCustomFieldType,
  onDeleteCustomField,
  onConfigureCustomFieldFormula,
  onAddCustomFieldOption,
  onRenameCustomFieldOption,
  onDeleteCustomFieldOption,
  onChangeTaskCustomFieldValue,
  onChangeTasksCustomFieldValue,
  onChangeTaskAssignee,
  onChangeTasksAssignee,
  onCreateTag,
  onRenameTag,
  onDeleteTag,
  onChangeTaskTag,
  onChangeTasksTag,
  onCreateTaskList,
  onRenameTaskList,
  onDeleteTaskList,
  onMoveTaskList,
  onMoveTaskListBefore,
  onMoveTaskListAfter,
  onChangeTaskList,
  onChangeTasksList,
  onAddChecklistItem,
  onRenameChecklistItem,
  onChangeChecklistItemCompleted,
  onDeleteChecklistItem,
  onMoveChecklistItem,
  onMoveProject,
  onMoveProjectBefore,
  onMoveProjectAfter,
  onCreateProject,
  onSaveProjectTemplate,
  onCreateProjectFromTemplate,
  onDeleteProjectTemplate,
  onSaveTaskTemplate,
  onCreateTaskFromTemplate,
  onDeleteTaskTemplate,
  onArchiveProject,
  onRestoreProject,
  onRenameProject,
  onChangeProjectDescription,
  onCreateTask,
  onCreateSubtask,
  onDuplicateTask,
  onArchiveTask,
  onRestoreTask,
  onRestoreTasks,
  onDeleteProject,
  onRenameTask,
  onDeleteTask,
  onDeleteTasks,
  onMoveTask,
  onMoveTaskBefore,
  onMoveTaskAfter,
  onChangeTaskStatus,
  onChangeTaskRecurrence,
  onChangeTaskTimeEstimate,
  onAddTaskTrackedMinutes,
  onStartTaskTimer,
  onStopTaskTimer,
  onDeleteTaskTimeEntry,
  onAddTaskAttachment,
  onDeleteTaskAttachment,
  onChangeTasksStatus,
  onChangeTaskPriority,
  onChangeTasksPriority,
  onArchiveTasks,
  onChangeTaskStartDate,
  onChangeTasksStartDate,
  onChangeTaskDueDate,
  onChangeTasksDueDate,
  onChangeTaskGanttSchedule,
  onChangeTaskMilestone,
  onCaptureTaskGanttBaseline,
  onChangeTaskDescription,
  onChangeTaskProject,
  onChangeTasksProject,
  initialViewPreferences = createDefaultViewPreferences(),
  onViewPreferencesChange,
}: AppProps) {
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null)
  const { help, taskSearchRef, showTaskFilters, setShowTaskFilters, showProjects, setShowProjects } = useWorkspaceShortcuts()
  const settings = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState<string | null>(null)
  const customFields = useMemo(() => state.customFields ?? [], [state.customFields])
  const view = useTaskViewPreferences(initialViewPreferences, customFields, onViewPreferencesChange, setError)
  const { preferences: viewPreferences, update: updatePreferences, group: taskGroup, mode: taskViewMode } = view
  const { query: searchQuery, status: statusFilter, priority: priorityFilter, dueDate: dueDateFilter, sort: taskSort } = viewPreferences
  const { effectiveFilter: effectiveCustomFieldFilter, effectiveSort: effectiveCustomFieldSort } = view.custom
  const textEditing = useTaskTextEditing({ rename: onRenameTask, describe: onChangeTaskDescription }, setError)
  const taskTimeEditing = useTaskTimeEditing({ onChangeTaskTimeEstimate, onAddTaskTrackedMinutes, onStartTaskTimer, onStopTaskTimer, onDeleteTaskTimeEntry }, setError)
  const customFieldEditing = useTaskCustomFieldEditing({ onChangeTaskCustomFieldValue })
  const taskChecklistEditing = useTaskChecklistEditing({ onAddChecklistItem, onRenameChecklistItem, onChangeChecklistItemCompleted, onDeleteChecklistItem, onMoveChecklistItem }, setError)
  const [draggedRow, setDraggedRow] = useState<Task | null>(null)
  const [taskReorderResult, setTaskReorderResult] = useState('')

  const hierarchy = useWorkspaceHierarchyEditing({
    onCreateProject, onRenameProject, onChangeProjectDescription,
    onCreateTaskList, onRenameTaskList, onCreateTask, onCreateSubtask,
  }, setError)

  const relationships = state.relationships ?? []
  const people = useMemo(() => state.people ?? [], [state.people])
  const tags = useMemo(() => state.tags ?? [], [state.tags])
  const lists = state.lists ?? []
  const directory = useMemo(() => ({
    tags: new Map(tags.map(tag => [tag.id, tag.name])),
    people: new Map(people.map(person => [person.id, person.name])),
  }), [tags, people])
  const boardField = taskViewMode === 'board'
    ? customFields.find(field => field.type === 'select' && field.id === viewPreferences.boardFieldId)
    : undefined
  const index = useMemo(() => deriveWorkspaceTaskIndex(state), [state])
  const { activeProjects, archivedProjects, activeTasks, archivedTaskRoots } = index
  const relationshipEditing = useTaskRelationshipEditing(index, { onCreateTaskRelationship, onDeleteTaskRelationship }, setError)
  const board = useBoardStatusInteraction(activeTasks, onChangeTaskStatus)
  const archivedTaskRootIds = useMemo(() => archivedTaskRoots.map(task => task.id), [archivedTaskRoots])
  const workspaceSummary = useMemo(() => summarizeTasks(activeTasks), [activeTasks])
  const projectLabel = activeProjects.length === 1 ? 'project' : 'projects'
  const taskLabel = workspaceSummary.total === 1 ? 'task' : 'tasks'

  const {
    effectiveProjectView, focusedList, visibleProjects, matchCount,
    page, pageCount, pageTotal, sections, visibleTasks, visibleTaskIds, changePage,
    calendarMonths, changeCalendarMonth,
  } = useTaskPage(index, view, customFields)
  const pageLabel = taskViewMode === 'list' ? 'Task list page'
    : taskViewMode[0].toUpperCase() + taskViewMode.slice(1) + ' page'
  const filtersActive = searchQuery !== '' || statusFilter !== 'all' || priorityFilter !== 'all' ||
    dueDateFilter !== 'all' || effectiveCustomFieldFilter !== undefined
  function resetBoardFilters() {
    view.clearFilters()
    board.setMessage('Board filters cleared')
    taskSearchRef.current?.focus()
  }
  const detailTask = detailTaskId === null ? undefined : index.activeTasksById.get(detailTaskId)
  const selectedTask = detailTask && (effectiveProjectView === 'all' || effectiveProjectView === detailTask.projectId) ? detailTask : undefined
  const selectedTaskId = selectedTask?.id
  function closeTaskDetails() {
    const trigger = selectedTaskId ? document.getElementById(`task-open-${selectedTaskId}`) : null
    const focusTarget = trigger ?? taskSearchRef.current ?? document.getElementById('workspace-content')
    focusTarget?.focus()
    setDetailTaskId(null)
  }
  function handleTaskRemoved(taskId: string) {
    const removedIds = collectTaskSubtreeIds(state.tasks, [taskId])
    if (detailTaskId && removedIds.has(detailTaskId)) {setDetailTaskId(null)}
    // Use the displayed order, which can differ from the sort order in Board and Timeline.
    const triggers = Array.from(document.querySelectorAll<HTMLButtonElement>('.task-detail-trigger'))
    const currentIndex = triggers.findIndex(trigger => trigger.dataset.taskId === taskId)
    const surviving = (trigger: HTMLButtonElement) => !removedIds.has(trigger.dataset.taskId ?? '')
    const focusTarget = triggers.slice(currentIndex + 1).find(surviving)
      ?? triggers.slice(0, currentIndex).reverse().find(surviving)
    const target = focusTarget ?? taskSearchRef.current ?? document.getElementById('workspace-content')
    target?.focus()
  }
  const bulk = useTaskBulkSelection(visibleTaskIds, archivedTaskRootIds, setError)
  const {
    selected: selectedVisibleTaskIds,
    selectedSet: selectedVisibleTaskIdSet,
    visibleSet: visibleTaskIdSet,
    allSelected: allVisibleTasksSelected,
    change: changeVisibleTaskSelection,
    changeAll: changeAllVisibleTaskSelection,
  } = bulk.active
  const {
    selected: selectedVisibleArchivedTaskIds,
    selectedSet: selectedVisibleArchivedTaskIdSet,
    allSelected: allArchivedTaskRootsSelected,
    change: changeArchivedTaskSelection,
    changeAll: changeAllArchivedTaskSelection,
    run: runArchivedBulkAction,
  } = bulk.archived
  const bulkSelectionMode = bulk.enabled
  const compactInteraction = {
    onChangeTaskDueDate,
    selectedTaskId,
    selectedTaskIds: selectedVisibleTaskIdSet,
    onSelectTask: changeVisibleTaskSelection,
    onOpenTask: setDetailTaskId,
  }
  function taskWorkItemProps(task: Task) {
    return {
      directory, textEditing, boardField, onChangeTaskCustomFieldValue,
      task, parentTask: task.parentTaskId === undefined ? undefined : index.tasksById.get(task.parentTaskId),
      immediateSubtaskCount: index.subtasksByParent.get(task.id)?.length ?? 0,
      viewMode: taskViewMode, manualSort: taskSort === 'manual' && !effectiveCustomFieldSort,
      draggedRow, setDraggedRow,
      canChangeStatus: !!onChangeTaskStatus,
      projectTasks: index.tasksByProject.get(task.projectId) ?? [],
      board,
      onReordered: setTaskReorderResult, onTaskRemoved: handleTaskRemoved, reportError: setError,
      onMoveTask, onMoveTaskBefore, onMoveTaskAfter, onChangeTaskPriority, onChangeTaskStartDate,
      onChangeTaskDueDate, onDuplicateTask, onSaveTaskTemplate, onArchiveTask, onDeleteTask,
    }
  }

  const gantt = useGanttInteraction({
    preferences: viewPreferences,
    updatePreferences,
    onError: setError,
    onChangeSchedule: onChangeTaskGanttSchedule,
    schedules: sections.flatMap(({ tasks, projection }) =>
      projection.mode === 'timeline' && tasks.length ? [projection.scheduleTasks] : []),
    visibleTaskIdSet,
    relationships,
    onSelect: bulk.select,
  })

  const previousProjects = useRef<ReadonlySet<string> | null>(null)
  useLayoutEffect(() => {
    const before = previousProjects.current
    if (!before) {return}
    previousProjects.current = null
    const added = activeProjects.find(project => !before.has(project.id))
    if (added) {document.getElementById(`task-title-${added.id}`)?.focus()}
  }, [activeProjects])

  function selectProject(projectView: string, listView?: string) {
    returnToTasks()
    setShowProjects(true)
    setDetailTaskId(null)
    updatePreferences({ projectView, listView })
  }

  const navigation = {
    projects: activeProjects, selected: effectiveProjectView, listId: focusedList?.id,
    listsByProject: index.listsByProject, onSelect: selectProject,
    countTasks: (projectId: string) => index.tasksByProject.get(projectId)?.length ?? 0,
  }

  const teams = useTeams()
  const teamPlaces = state.teamPlaces?.flatMap(place => {
    const [author, id] = place.id.split(':')
    return author === teams.username && id ? [{ id, folder: place.folder }] : []
  })
  const local = useLocalFiles(state)
  const [manage, setManage] = useState<{ id: string }>()
  useLayoutEffect(() => {
    if (!manage) {return}
    const panel = document.getElementById('project-management-' + manage.id)
    if (panel?.tagName === 'DETAILS') {
      panel.setAttribute('open', '')
      panel.querySelector('summary')?.focus()
      panel.scrollIntoView?.({ block: 'nearest' })
    }
  }, [manage])
  const [popup, setPopup] = useState<Editor>()
  const editor = popup?.target
  const closePopup = useCallback(() => setPopup(undefined), [])
  const organize: Organize = (target, anchor) => {
    setPopup(previous => previous?.anchor === anchor && previous.target.kind === target.kind ? undefined : { target, anchor })
  }
  const folders = useMemo(() => folderIndex({
    projects: state.projects, filePlaces: state.filePlaces, folders: state.folders, lists: state.lists, knowledgeDocuments: state.knowledgeDocuments,
  }), [state.projects, state.filePlaces, state.folders, state.lists, state.knowledgeDocuments])
  const tree = { ...navigation, teams: teams.sessions, teamPlaces, folders, files: local.files, openFile: local.select,
    pages: state.knowledgeDocuments, colors: viewPreferences.projectColors,
    counts: index.listCounts, organize: pageCommands ? organize : undefined }
  function createdProject() {
    returnToTasks()
    previousProjects.current = index.activeProjectIds
    setShowProjects(true)
    if (effectiveProjectView !== 'all') {updatePreferences({ projectView: 'all', listView: undefined })}
  }
  const creator = onCreateProject ? <ProjectCreator editing={hierarchy.project} onCreated={createdProject} /> : null
  const firstProject = activeProjects.length === 0
  const noTasks = activeTasks.length === 0
  const currentProject = activeProjects.find(project => project.id === effectiveProjectView)

  return (
    <>
      <WorkspaceSectionNavigation create={pageCommands ? anchor => organize({ kind: 'new' }, anchor) : undefined} hasDataSettings={hasDataSettings} onSettings={() => settings.current?.showModal()}
        onAllProjects={() => {setShowProjects(true); updatePreferences({ projectView: 'all', listView: undefined })}}>
        <WorkspaceProjectNavigation {...tree} />
      </WorkspaceSectionNavigation>
      {pageCommands && popup && editor && (editor.kind === 'new'
        ? <NewItem people={() => organize({ kind: 'people', folder: editor.destination?.folder }, popup.anchor)}
            share={() => organize({ kind: 'shared', folder: editor.destination?.folder }, popup.anchor)} anchor={popup.anchor} commands={pageCommands} select={selectProject} destination={editor.destination}
            folders={folders} createdProject={createdProject} close={closePopup} />
        : (editor.kind === 'people' || editor.kind === 'shared') && !teams.username
          ? <ItemPopover label="Account" title={editor.kind === 'people' ? 'Add People' : 'New shared folder'} anchor={popup.anchor} close={closePopup}>
              <JoinTeam teams={teams} inline />
            </ItemPopover>
        : editor.kind === 'people' ? <FolderPeople key={teams.username} anchor={popup.anchor} close={closePopup} teams={teams}
            state={state} files={local.files} commands={pageCommands} folders={folders} folder={editor.folder} />
        : editor.kind === 'shared' ? <SharedFolderForm anchor={popup.anchor} close={closePopup} teams={teams}
            parent={editor.parent} folder={editor.folder} commands={pageCommands} />
        : <ItemActions anchor={popup.anchor} manage={id => {selectProject(id); setManage({ id })}} item={editor} commands={pageCommands} folders={folders} organize={organize}
            close={closePopup} removed={() => {
              if (editor.kind === 'project' && effectiveProjectView === editor.id) {updatePreferences({ projectView: 'all', listView: undefined })}
              if (editor.kind === 'list' && focusedList?.id === editor.id) {updatePreferences({ listView: undefined })}
              if (editor.kind === 'page' && window.location.hash === '#' + pagePath(editor.id)) {window.location.hash = 'workspace-pages'}
            }} />)}
      {pageCommands && <Pages teams={teams.sessions} teamPlaces={teamPlaces} files={local.files} openFile={local.select} fileError={local.error} state={state} commands={pageCommands} organize={organize} select={selectProject}>
        <WorkspaceProjectNavigation {...tree} expanded />
      </Pages>}
      {local.selected && pageCommands && <FileDialog item={local.selected} state={state} commands={pageCommands}
        folders={folders} close={() => local.select(undefined)} />}
      <Team teams={teams} organize={organize} places={teamPlaces} />
      <main style={taskIconMasks} data-view={taskViewMode} id="workspace-content" tabIndex={-1}
        data-empty={firstProject ? 'workspace' : noTasks ? 'tasks' : undefined}
        className={`workspace-shell${selectedTask ? ' workspace-shell-with-detail' : ''}`}>
      <div className="workspace-main-content">
      <div className="workspace-overview">
        <WorkspaceProjectPicker {...navigation} />
        <div className="view-heading">{currentProject
          ? <span className="project-dot" aria-hidden="true" style={{ backgroundColor: projectColorValue(currentProject.id, viewPreferences.projectColors) }} />
          : <WorkspaceIcon name="folder" />}{currentProject?.name ?? 'Tasks'}{focusedList ? <><WorkspaceIcon name="chevron" />{focusedList.name}</> : null}</div>
        <nav aria-label="Task views" className="workspace-navigation">
          <a href="#workspace-filters" onClick={() => setShowTaskFilters(true)}>Task filters</a>
          <a href="#workspace-projects" onClick={() => setShowProjects(true)}>Lists</a>
        </nav>
        <p className="workspace-summary">
          {activeProjects.length} {projectLabel} · {workspaceSummary.total}{' '}
          {taskLabel} · {workspaceSummary.done} done
        </p>

        <ActivityHistory entries={state.activity ?? []} />
      </div>

      <TaskViewToolbar resultCount={matchCount} onHelp={() => help.current?.showModal()} view={view} taskSearchRef={taskSearchRef} showTaskFilters={showTaskFilters}
        onToggleFilters={() => setShowTaskFilters(!showTaskFilters)} />
      {taskViewMode === 'board' && activeProjects.length ? (
        <WorkflowControls fields={customFields} field={boardField} select={boardFieldId => updatePreferences({ boardFieldId })}
          onCreateCustomField={onCreateCustomField} onAddCustomFieldOption={onAddCustomFieldOption} />
      ) : null}
      <div className="workspace-feedback" aria-label="Task updates" role="group">
        {error ? <p role="alert">{error}</p> : null}
        <p role="status" aria-label="Task reorder result" aria-live="polite">{taskReorderResult}</p>
        {taskReorderResult && <button type="button" aria-label="Dismiss reorder message" onClick={() => setTaskReorderResult('')}>×</button>}
        {onUndoOrder && taskReorderResult && <button type="button" aria-label="Undo task reorder" onClick={() => {
          if (onUndoOrder()) {setTaskReorderResult('Task order restored')}
        }}>Undo reorder</button>}
        <BoardStatusFeedback interaction={board} showUndo={taskViewMode === 'board'} />
      </div>
      {pageCount > 1 && (
        <TaskPager label={pageLabel} count={pageTotal} page={page} pageCount={pageCount}
          onChange={number => {setDetailTaskId(null); changePage(number)}} />
      )}
      <div className="workspace-selection" data-bulk={bulkSelectionMode} role="region" aria-label="Task selection">
        <label>
          <input
            type="checkbox"
            id="select-visible-tasks"
            aria-label="Select all visible tasks"
            ref={input => {
              if (input) {input.indeterminate = selectedVisibleTaskIds.length > 0 && !allVisibleTasksSelected}
            }}
            checked={allVisibleTasksSelected}
            onChange={(event) =>
              changeAllVisibleTaskSelection(event.target.checked)
            }
          />
          Select all visible tasks
        </label>
        {activeProjects.length > 0 && activeTasks.length === 0 ? (
          <p role="status" aria-label="No tasks yet">No tasks yet. Add a task to a list below.</p>
        ) : null}
        {matchCount === 0 && activeTasks.length > 0 ? (
          <div role="status" aria-label="No matching tasks">
            <p>No tasks match the current filters.</p>
            <button type="button" onClick={() => {
              view.clearFilters()
            }}>Clear filters and show tasks</button>
          </div>
        ) : null}
        <span role="status" aria-label="Visible task count">
          {visibleTaskIds.length} visible {visibleTaskIds.length === 1 ? 'task' : 'tasks'}
        </span>
        <span hidden={!bulkSelectionMode && !selectedVisibleTaskIds.length}>
          {selectedVisibleTaskIds.length}{' '}
          {selectedVisibleTaskIds.length === 1 ? 'task' : 'tasks'} selected
        </span>
        {onRestoreTasks ? (
          <span hidden={!archivedTaskRoots.length}>
            {selectedVisibleArchivedTaskIds.length}{' '}
            {selectedVisibleArchivedTaskIds.length === 1
              ? 'archived task'
              : 'archived tasks'}{' '}
            selected
          </span>
        ) : null}
      </div>
      {bulkSelectionMode ? (
        <section className="workspace-bulk-actions" aria-label="Bulk task actions">
          <BulkTaskActions
            bulk={bulk}
            onExit={() => {
              bulk.exit()
              document.getElementById('select-visible-tasks')?.focus()
            }}
            commands={{ onChangeTasksStatus, onChangeTasksPriority, onChangeTasksTag, onChangeTasksAssignee, onChangeTasksStartDate, onChangeTasksDueDate, onChangeTasksCustomFieldValue, onChangeTasksProject, onChangeTasksList, onArchiveTasks, onDeleteTasks }}
            visibleTasks={visibleTasks}
            projects={activeProjects}
            lists={lists}
            customFields={customFields}
            tags={tags}
            people={people}
          />
        </section>
      ) : null}
      <button type="button" className="toggle-projects" title={showProjects ? "Hide lists and tasks" : "Show lists and tasks"} aria-controls="workspace-projects"
        aria-label={showProjects ? "Hide lists and tasks" : "Show lists and tasks"} aria-expanded={showProjects} onClick={() => setShowProjects(value => !value)}>
        <WorkspaceIcon name="chevron" />
      </button>
      <div id="workspace-projects" role="region" aria-label="Lists and tasks" className="workspace-projects" hidden={!showProjects}>


      {activeProjects.length === 0 ? (
        <div role="status" aria-label="Getting started" className="workspace-empty-guidance">
          <FirstStep project>{creator}</FirstStep>
          {!creator ? <a id="project-create" href="#project-create">Go to list creation</a> : null}
        </div>
      ) : null}


      {taskViewMode === 'timeline' && activeProjects.length > 0 ? (
        <details className="planning-tools">
          <summary>Planning tools{gantt.controls.criticalOnly || gantt.controls.workingCriticalOnly ? ' · Critical only' : ''}</summary>
          <div className="schedule-tools"><GanttViewControls {...gantt.controls} /></div>
        </details>
      ) : null}

      {activeProjects.length === 0 ? (
        <p className="no-projects">No lists yet.</p>
      ) : (
        sections.map(section => {
          const { project, projectLists, projectSummary } = section
          const composer = <TaskCreator focusedList={focusedList} project={project} lists={projectLists} editing={hierarchy.task} />
          return (
            <section key={project.id} className="workspace-project" data-vacant={!projectSummary.total}>
              <div className="project-bar">
                <ProjectHeading section={section} color={projectColorValue(project.id, viewPreferences.projectColors)} />
                <WorkspaceProjectManagement project={project} activeProjects={activeProjects}
                  color={viewPreferences.projectColors?.[project.id]}
                  onColorChange={color => {
                    const next = { ...viewPreferences.projectColors }
                    if (color) {next[project.id] = color}
                    else {delete next[project.id]}
                    updatePreferences({ projectColors: next })
                  }}
                  projectLists={projectLists} listCounts={index.listCounts}
                  projectEditing={hierarchy.project} listEditing={hierarchy.list}
                  onDeleteTaskList={onDeleteTaskList}
                  onMoveTaskList={onMoveTaskList} onMoveTaskListBefore={onMoveTaskListBefore}
                  onMoveTaskListAfter={onMoveTaskListAfter} onMoveProject={onMoveProject}
                  onMoveProjectBefore={onMoveProjectBefore} onMoveProjectAfter={onMoveProjectAfter}
                  onArchiveProject={onArchiveProject} onDeleteProject={onDeleteProject}
                  onSaveProjectTemplate={onSaveProjectTemplate} reportError={setError}
                  onProjectRemoved={projectId => {
                    if (effectiveProjectView === projectId) {updatePreferences({ projectView: 'all', listView: undefined })}
                  }} />
                {noTasks && visibleProjects.length === 1 && taskViewMode !== 'board' ? <FirstStep>{composer}</FirstStep> : composer}
              </div>
              <ProjectTaskView section={section} interaction={compactInteraction} itemProps={taskWorkItemProps}
                grouped={taskGroup !== 'none'} bulk={bulkSelectionMode}
                calendar={{ focus: calendarMonths.get(project.id) ?? '', onDueDate: onChangeTaskDueDate,
                  setFocus: month => changeCalendarMonth(project.id, month) }}
                schedule={{ relationships, gantt }} board={board} field={boardField}
                onChangeField={onChangeTaskCustomFieldValue} clearFilters={filtersActive ? resetBoardFilters : undefined} />
            </section>
          )
        })
      )}

      <WorkspaceTemplates
        taskTemplates={state.taskTemplates ?? []}
        projectTemplates={state.projectTemplates ?? []}
        activeProjects={activeProjects}
        lists={lists}
        onCreateTaskFromTemplate={onCreateTaskFromTemplate}
        onCreateProjectFromTemplate={onCreateProjectFromTemplate}
        onDeleteTaskTemplate={onDeleteTaskTemplate}
        onDeleteProjectTemplate={onDeleteProjectTemplate}
        setError={setError}
      />

      {archivedProjects.length > 0 ? (
        <section>
          <h2>Archived lists</h2>
          <ul>
            {archivedProjects.map((project) => (
              <li key={project.id}>
                <span>{project.name}</span>
                {onRestoreProject ? (
                  <button
                    type="button"
                    onClick={() => onRestoreProject(project.id)}
                  >
                    Restore list {project.name}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {archivedTaskRoots.length > 0 ? (
        <section>
          <h2>Archived tasks</h2>
          {onRestoreTasks ? (
            <>
              <label>
                <input
                  type="checkbox"
                  aria-label="Select all archived tasks"
                  checked={allArchivedTaskRootsSelected}
                  onChange={(event) =>
                    changeAllArchivedTaskSelection(event.target.checked)
                  }
                />
                Select all archived tasks
              </label>
              <button
                type="button"
                disabled={selectedVisibleArchivedTaskIds.length === 0}
                onClick={() =>
                  runArchivedBulkAction(() =>
                    onRestoreTasks(selectedVisibleArchivedTaskIds),
                  )
                }
              >
                Restore selected archived tasks
              </button>
            </>
          ) : null}
          <ul>
            {archivedTaskRoots.map((task) => (
              <li key={task.id}>
                {onRestoreTasks ? (
                  <label>
                    <input
                      type="checkbox"
                      aria-label={`Select archived task ${task.title}`}
                      checked={selectedVisibleArchivedTaskIdSet.has(task.id)}
                      onChange={(event) =>
                        changeArchivedTaskSelection(task.id, event.target.checked)
                      }
                    />
                    Select archived task {task.title}
                  </label>
                ) : null}
                <span>{task.title}</span>
                {onRestoreTask ? (
                  <button
                    type="button"
                    onClick={() => onRestoreTask(task.id)}
                  >
                    Restore task {task.title}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      </div>
      </div>
      <ShortcutGuide dialog={help} />
      {selectedTask ? (
        <TaskDetailPanel task={selectedTask} people={people} tags={tags} customFields={customFields}
          parent={selectedTask.parentTaskId ? index.activeTasksById.get(selectedTask.parentTaskId) : undefined}
          subtasks={index.subtasksByParent.get(selectedTask.id) ?? []} onNavigate={setDetailTaskId}
          lists={index.listsByProject.get(selectedTask.projectId) ?? []} activeProjects={activeProjects}
          relationshipEditing={relationshipEditing} customFieldEditing={customFieldEditing}
          subtaskEditing={hierarchy.task} taskChecklistEditing={taskChecklistEditing}
          textEditing={textEditing} taskTimeEditing={taskTimeEditing}
          onChangeTaskAssignee={onChangeTaskAssignee} onChangeTaskTag={onChangeTaskTag}
          onChangeTaskList={onChangeTaskList} onChangeTaskProject={onChangeTaskProject}
          onAddTaskAttachment={onAddTaskAttachment} onDeleteTaskAttachment={onDeleteTaskAttachment}
          onChangeTaskRecurrence={onChangeTaskRecurrence}
          reportError={setError} onClose={closeTaskDetails}>
          {taskViewMode !== 'list' && taskViewMode !== 'board' ? (
            <section key={selectedTask.id} className="task-detail-quick-edit" aria-label="Task properties">
              {taskViewMode === 'timeline' ? (
                <GanttScheduleEditor
                  task={selectedTask} gantt={gantt} onChangeTaskMilestone={onChangeTaskMilestone}
                  onChangeTaskStartDate={onChangeTaskStartDate} onChangeTaskDueDate={onChangeTaskDueDate}
                  onCaptureTaskGanttBaseline={onCaptureTaskGanttBaseline} />
              ) : null}
              <TaskWorkItemControls {...taskWorkItemProps(selectedTask)}
                onChangeTaskStartDate={taskViewMode === 'timeline' && gantt.canSchedule ? undefined : onChangeTaskStartDate}
                onChangeTaskDueDate={taskViewMode === 'timeline' && gantt.canSchedule ? undefined : onChangeTaskDueDate} />
            </section>
          ) : <TaskQuickFields inspector {...taskWorkItemProps(selectedTask)} />}
        </TaskDetailPanel>
      ) : null}
    </main>
      <WorkspaceDialog dialog={settings} id="workspace-setup" title="Settings" closeLabel="Close settings">
        {error ? <p>{error}</p> : null}
        <WorkspaceMetadataPanels
          customFields={customFields}
          tags={tags}
          setError={setError}
          clearTaskFieldDrafts={customFieldEditing.clearField}
          onAddCustomFieldOption={onAddCustomFieldOption}
          onChangeCustomFieldType={onChangeCustomFieldType}
          onConfigureCustomFieldFormula={onConfigureCustomFieldFormula}
          onCreateCustomField={onCreateCustomField}
          onCreateTag={onCreateTag}
          onDeleteCustomField={onDeleteCustomField}
          onDeleteCustomFieldOption={onDeleteCustomFieldOption}
          onDeleteTag={onDeleteTag}
          onRenameCustomField={onRenameCustomField}
          onRenameCustomFieldOption={onRenameCustomFieldOption}
          onRenameTag={onRenameTag}
        />
      </WorkspaceDialog>
    </>
  )
}
