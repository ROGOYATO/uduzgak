import { projectColorValue } from './domain/project-color'
import { WorkflowBoard, WorkflowControls } from './WorkflowBoard'
import { FirstStep } from './FirstStep'
import { WorkspaceIcon } from './WorkspaceIcon'
import { TaskCalendarView } from './TaskCalendarView'
import { GanttScheduleEditor } from './GanttScheduleEditor'
import { TaskViewToolbar } from './TaskViewToolbar'
import { TaskWorkItem, TaskWorkItemControls } from './TaskWorkItem'
import type { TaskWorkItemCommands } from './TaskWorkItem'
import { TaskTableView, TaskTimelineView } from './TaskCompactViews'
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
import { BoardColumn, BoardStatusFeedback, useBoardStatusInteraction } from './BoardStatusInteraction'
import type { TaskStatusTransition } from './application/task-status-transition'
import { WorkspaceMetadataPanels } from './WorkspaceMetadataPanels'
import type { WorkspaceMetadataCommands } from './WorkspaceMetadataPanels'
import { useTaskTextEditing } from './TaskTextEditing'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { GanttViewControls } from './GanttViewControls'
import { WorkspaceProjectNavigation } from './WorkspaceProjectNavigation'
import { useGanttInteraction } from './GanttInteraction'
import { GanttProjectOverview } from './GanttProjectOverview'
import { createTaskPage, taskPageSize } from './domain/task-view-projections'
import { selectVisibleTasks } from './domain/visible-task-selection'
import { deriveWorkspaceTaskIndex } from './domain/workspace-task-view-index'
import { summarizeTasks } from './domain/task-summary'
import { collectTaskSubtreeIds } from './domain/task-hierarchy'
import { useTaskRelationshipEditing } from './TaskRelationshipEditing'
import type { TaskRelationshipCommands } from './TaskRelationshipEditing'
import { createDefaultViewPreferences } from './domain/view-preferences'
import type { ViewPreferences } from './domain/view-preferences'
import type { Task, TaskStatus } from './domain/task'
import { describeTaskActivityEntry, emptyWorkspace } from './domain/workspace'
import type { WorkspaceState } from './domain/workspace'

export interface AppProps extends TaskWorkItemCommands, ProjectManagementCommands, TaskDetailCommands, TaskRelationshipCommands, WorkspaceTemplateCommands, WorkspaceHierarchyCommands, TaskCustomFieldCommands, BulkTaskCommands, TaskTimeCommands, TaskChecklistCommands, WorkspaceMetadataCommands {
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
  onCreatePerson,
  onRenamePerson,
  onDeletePerson,
  onChangeTaskAssignee,
  onChangeTasksAssignee,
  onCreateTag,
  onRenameTag,
  onDeleteTag,
  onChangeTaskTag,
  onChangeTasksTag,
  onCreateArea,
  onRenameArea,
  onDeleteArea,
  onMoveArea,
  onChangeProjectArea,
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
  const [activityHistoryOpen, setActivityHistoryOpen] = useState(false)
  const [showTaskFilters, setShowTaskFilters] = useState(false)
  const [showProjects, setShowProjects] = useState(true)
  const help = useRef<HTMLDialogElement>(null)
  const settings = useRef<HTMLDialogElement>(null)
  const taskSearchRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    function handleWorkspaceShortcut(event: KeyboardEvent) {
      const target = event.target
      const appMain = document.getElementById('workspace-content')
      const appHeader = document.querySelector('.workspace-app-header')
      // oxlint-disable-next-line @nkzw/no-instanceof -- Same-document DOM event target must be narrowed before accessing DOM properties.
      if (target instanceof Node && target !== document.body &&
        target !== document.documentElement &&
        !appMain?.contains(target) && !appHeader?.contains(target)) {return}
      const slash = event.key === '/' && !event.ctrlKey && !event.metaKey
      const controlSearch = event.key.toLowerCase() === 'k' && (event.ctrlKey !== event.metaKey)
      // oxlint-disable-next-line @nkzw/no-instanceof -- Same-document event target must be a DOM element.
      const editable = target instanceof HTMLElement &&
        (target.matches('input, textarea, select') || target.isContentEditable)
      if (event.defaultPrevented || event.repeat || event.isComposing || event.altKey || (editable && !controlSearch) || document.querySelector('dialog[open]')) {return}
      if (appMain && getComputedStyle(appMain).display === 'none') {return}
      if (!event.ctrlKey && !event.metaKey) {
        if (event.key === '?') {
          event.preventDefault()
          help.current?.showModal()
          return
        }
        if (event.shiftKey && event.key.toLowerCase() === 'f') {
          event.preventDefault()
          setShowTaskFilters(current => !current)
          return
        }
        if (event.shiftKey && event.key.toLowerCase() === 'n') {
          const input = document.activeElement?.closest('.workspace-project')?.querySelector<HTMLInputElement>('.task-composer input')
            ?? appMain?.querySelector<HTMLInputElement>('.task-composer input')
            ?? appMain?.querySelector<HTMLInputElement>('#project-name')
          if (!input) {return}
          event.preventDefault()
          setShowProjects(true)
          requestAnimationFrame(() => input.focus())
          return
        }
      }
      if (!slash && !controlSearch) {return}
      event.preventDefault()
      taskSearchRef.current?.focus()
      taskSearchRef.current?.select()
    }
    document.addEventListener('keydown', handleWorkspaceShortcut)
    return () => document.removeEventListener('keydown', handleWorkspaceShortcut)
  }, [])
  const [error, setError] = useState<string | null>(null)
  const customFields = useMemo(() => state.customFields ?? [], [state.customFields])
  const view = useTaskViewPreferences(initialViewPreferences, customFields, onViewPreferencesChange, setError)
  const { preferences: viewPreferences, update: updatePreferences, group: taskGroup, mode: taskViewMode } = view
  const { projectView, query: searchQuery, status: statusFilter, priority: priorityFilter, dueDate: dueDateFilter, sort: taskSort } = viewPreferences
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
  const areas = state.areas ?? []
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
  const archivedTaskRootIds = archivedTaskRoots.map((task) => task.id)
  const workspaceSummary = useMemo(() => summarizeTasks(activeTasks), [activeTasks])
  const projectLabel = activeProjects.length === 1 ? 'project' : 'projects'
  const taskLabel = workspaceSummary.total === 1 ? 'task' : 'tasks'

  const effectiveProjectView =
    projectView === 'all' ||
    index.activeProjectIds.has(projectView)
      ? projectView
      : 'all'
  const focusedList = index.listsByProject.get(effectiveProjectView)?.find(list => list.id === viewPreferences.listView)
  const visibleProjects = activeProjects.filter(
    (project) =>
      effectiveProjectView === 'all' || project.id === effectiveProjectView,
  )
  const visibleProjectIds = new Set(visibleProjects.map((project) => project.id))
  const matches = useMemo(() => {
    const scoped = effectiveProjectView === 'all' ? activeTasks : index.tasksByProject.get(effectiveProjectView) ?? []
    return selectVisibleTasks(
      focusedList ? scoped.filter(task => task.listId === focusedList.id) : scoped,
      {
        query: searchQuery,
        status: statusFilter,
        priority: priorityFilter,
        dueDate: dueDateFilter,
        customField: effectiveCustomFieldFilter,
      },
      taskSort,
      customFields,
      effectiveCustomFieldSort,
    )
  }, [effectiveProjectView, activeTasks, index, focusedList, searchQuery, statusFilter, priorityFilter,
    dueDateFilter, effectiveCustomFieldFilter, taskSort, customFields, effectiveCustomFieldSort])
  const pageLabel = taskViewMode === 'board' ? 'Board page' : 'Task list page'
  const [requestedPage, setRequestedPage] = useState({ preferences: viewPreferences, number: 1 })
  const [calendarMonths, setCalendarMonths] = useState(new Map<string, string>())
  function changeCalendarMonth(projectId: string, month: string) {
    setCalendarMonths(current => {
      const next = new Map(current)
      if (month) {next.set(projectId, month)}
      else {next.delete(projectId)}
      return next
    })
  }
  const { page, pageCount, sections, visibleTasks } = createTaskPage({
    calendarMonths,
    mode: taskViewMode, group: taskGroup, matches, projects: visibleProjects,
    listsByProject: index.listsByProject,
    requestedPage: requestedPage.preferences === viewPreferences ? requestedPage.number : 1,
  })
  const detailTask = detailTaskId === null ? undefined : index.activeTasksById.get(detailTaskId)
  const selectedTask = detailTask && visibleProjectIds.has(detailTask.projectId) ? detailTask : undefined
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
  const visibleTaskIds = visibleTasks.map(task => task.id)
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
    selectedTaskId,
    selectedTaskIds: selectedVisibleTaskIdSet,
    onSelectTask: changeVisibleTaskSelection,
    onOpenTask: setDetailTaskId,
  }
  function taskWorkItemProps(task: Task) {
    return {
      directory, textEditing, boardField, onChangeTaskCustomFieldValue,
      task, parentTask: task.parentTaskId === undefined ? undefined : index.tasksById.get(task.parentTaskId),
      immediateSubtaskCount: index.subtaskCounts.get(task.id) ?? 0,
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
    visibleProjects,
    visibleTasks: activeTasks.filter(task => visibleTaskIdSet.has(task.id)),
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

  const creator = onCreateProject ? <ProjectCreator editing={hierarchy.project} onCreated={() => {
    previousProjects.current = index.activeProjectIds
    document.getElementById('new-project')?.removeAttribute('open')
    setShowProjects(true)
    if (effectiveProjectView !== 'all') {updatePreferences({ projectView: 'all', listView: undefined })}
  }} /> : null
  const firstProject = activeProjects.length === 0
  const noTasks = activeTasks.length === 0
  const currentProject = activeProjects.find(project => project.id === effectiveProjectView)

  return (
    <>
      <header className="workspace-app-header">
        <h1>uduzgak</h1>
      </header>
      <main data-view={taskViewMode} id="workspace-content" tabIndex={-1}
        data-empty={firstProject ? 'workspace' : noTasks ? 'tasks' : undefined}
        className={`workspace-shell${selectedTask ? ' workspace-shell-with-detail' : ''}`}>
      <WorkspaceProjectNavigation colors={viewPreferences.projectColors} onSettings={() => settings.current?.showModal()} creator={creator} areas={areas} projects={activeProjects} selected={effectiveProjectView}
        listsByProject={index.listsByProject} counts={index.listCounts} listId={focusedList?.id}
        countTasks={projectId => index.tasksByProject.get(projectId)?.length ?? 0}
        onSelect={(projectId, listView) => {setShowProjects(true); setDetailTaskId(null); updatePreferences({ projectView: projectId, listView })}} />
      <div className="workspace-main-content">
      <div className="workspace-overview">
        <div className="view-heading">{currentProject
          ? <span className="project-dot" aria-hidden="true" style={{ backgroundColor: projectColorValue(currentProject.id, viewPreferences.projectColors) }} />
          : <WorkspaceIcon name="folder" />}{currentProject?.name ?? 'All projects'}{focusedList ? <><WorkspaceIcon name="chevron" />{focusedList.name}</> : null}</div>
        <nav aria-label="Workspace navigation" className="workspace-navigation">
          <a href="#workspace-filters" onClick={() => setShowTaskFilters(true)}>Task filters</a>
          <a href="#workspace-projects" onClick={() => setShowProjects(true)}>Projects</a>
        </nav>
        <p className="workspace-summary">
          {activeProjects.length} {projectLabel} · {workspaceSummary.total}{' '}
          {taskLabel} · {workspaceSummary.done} done
        </p>

        <button
          type="button"
          className="activity-toggle"
          title="Activity history"
          aria-expanded={activityHistoryOpen}
          aria-label={activityHistoryOpen ? 'Hide activity history' : `Show activity history (${state.activity?.length ?? 0})`}
          onClick={() => setActivityHistoryOpen((current) => !current)}
        >
          <WorkspaceIcon name="history" /> Activity
        </button>
      </div>
      {activityHistoryOpen ? (
        <section>
          <h2>Activity history</h2>
          {(state.activity?.length ?? 0) === 0 ? (
            <p>No activity yet.</p>
          ) : (
            <ol aria-label="Activity history entries">
              {[...(state.activity ?? [])].reverse().map((entry) => (
                <li key={entry.sequence}>
                  <time dateTime={entry.occurredAt}>{entry.occurredAt}</time>{' '}
                  {describeTaskActivityEntry(entry)}
                </li>
              ))}
            </ol>
          )}
        </section>
      ) : null}

      <TaskViewToolbar resultCount={matches.length} onHelp={() => help.current?.showModal()} view={view} taskSearchRef={taskSearchRef} showTaskFilters={showTaskFilters}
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
      {pageCount > 1 ? (
        <label>
          {pageLabel}
          <select aria-label={pageLabel} value={page}
            onChange={event => {
              setDetailTaskId(null)
              setRequestedPage({ preferences: viewPreferences, number: Number(event.target.value) })
            }}>
            {Array.from({ length: pageCount }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1} ({i * taskPageSize + 1} to {Math.min((i + 1) * taskPageSize, matches.length)} of {matches.length})
              </option>
            ))}
          </select>
        </label>
      ) : null}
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
          <p role="status" aria-label="No tasks in workspace">No tasks yet. Add a task to a project below.</p>
        ) : null}
        {matches.length === 0 && activeTasks.length > 0 ? (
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
      <button type="button" className="toggle-projects" title={showProjects ? "Hide projects and tasks" : "Show projects and tasks"} aria-controls="workspace-projects"
        aria-label={showProjects ? "Hide projects and tasks" : "Show projects and tasks"} aria-expanded={showProjects} onClick={() => setShowProjects(value => !value)}>
        <span className="sr">{showProjects ? "Hide projects and tasks" : "Show projects and tasks"}</span>
        {showProjects ? '−' : '+'}
      </button>
      <div id="workspace-projects" role="region" aria-label="Projects and tasks" className="workspace-projects" hidden={!showProjects}>


      {activeProjects.length === 0 ? (
        <div role="status" aria-label="Empty workspace guidance" className="workspace-empty-guidance">
          <FirstStep project>{creator}</FirstStep>
          {!creator ? <a id="project-create" href="#project-create">Go to project creation</a> : null}
        </div>
      ) : null}


      {taskViewMode === 'gantt' && activeProjects.length > 0 ? (
        <div className="schedule-tools"><GanttViewControls {...gantt.controls} /></div>
      ) : null}

      {activeProjects.length === 0 ? (
        <p className="no-projects">No projects yet.</p>
      ) : (
        sections.map(({ project, projectLists, tasks, onOtherPage, projection }) => {
          const allTasks = index.tasksByProject.get(project.id) ?? []
          const projectTasks = focusedList ? allTasks.filter(task => task.listId === focusedList.id) : allTasks
          const projectSummary = summarizeTasks(projectTasks)
          const renderTask = (task: Task) => {
            if (bulkSelectionMode && taskViewMode === 'list') {
              return (
                <li className="bulk-row" key={`task:${task.id}`}>
                  <label>
                    <input
                      type="checkbox"
                      id={`bulk-row-${task.id}`}
                      aria-label={`Select task ${task.title}`}
                      checked={selectedVisibleTaskIdSet.has(task.id)}
                      onChange={(event) =>
                        changeVisibleTaskSelection(
                          task.id,
                          event.target.checked,
                        )
                      }
                    />
                    <span>{task.title}</span>
                  </label>
                  <span className="task-tag" data-status={task.status}>{task.status === 'todo' ? 'To do' : task.status}</span>
                </li>
              )
            }

            return <TaskWorkItem key={`task:${task.id}`} {...taskWorkItemProps(task)}
              detailsOpen={selectedTaskId === task.id}
              selected={selectedVisibleTaskIdSet.has(task.id)}
              onOpenDetails={() => setDetailTaskId(task.id)}
              onSelect={selected => {
                changeVisibleTaskSelection(task.id, selected)
                if (selected && taskViewMode === 'list') {
                  requestAnimationFrame(() => document.getElementById(`bulk-row-${task.id}`)?.focus({ preventScroll: true }))
                }
              }} />
          }

          return (
            <section key={project.id} className="workspace-project" data-vacant={!projectTasks.length}>
              <div className="project-headline">
                <h2><span className="project-dot" aria-hidden="true" style={{ backgroundColor: projectColorValue(project.id, viewPreferences.projectColors) }} />{project.name}</h2>
                <p className="project-summary">
                  {projectSummary.done} of {projectSummary.total} tasks done
                </p>

                <p className="project-visible-count">
                  Showing {tasks.length} of {projectTasks.length} tasks
                </p>
                <a className="project-management-link" aria-label="Manage project" title="Manage project" onClick={() => {
                  const panel = document.getElementById(`project-management-${project.id}`)
                  panel?.setAttribute('open', '')
                }} href={`#project-management-${encodeURIComponent(project.id)}`}>
                  <WorkspaceIcon name="more" />
                </a>
              </div>
              {noTasks && visibleProjects.length === 1 && taskViewMode !== 'board' ? (
                <FirstStep><TaskCreator focusedList={focusedList} project={project} lists={projectLists} editing={hierarchy.task} /></FirstStep>
              ) : <TaskCreator focusedList={focusedList} project={project} lists={projectLists} editing={hierarchy.task} />}

              {tasks.length === 0 && taskViewMode !== 'board' ? (
                <p className="project-empty">{onOtherPage ? 'Matching tasks are on another page.' :
                  projectTasks.length === 0 ? 'No tasks yet.' : 'No matching tasks.'}</p>
              ) : (
                <>
                  {taskViewMode === 'board' ? (
                    <>
                      {searchQuery !== '' || statusFilter !== 'all' || priorityFilter !== 'all' || dueDateFilter !== 'all' || effectiveCustomFieldFilter !== undefined ? (
                        <button type="button" data-testid="board-reset-filters" title="Clear active Board task filters" aria-description="Clear filters while keeping the current view" onClick={() => {
                          view.clearFilters()
                          board.setMessage('Board filters cleared')
                          taskSearchRef.current?.focus()
                        }}>Show all Board tasks</button>
                      ) : null}
                      <p role="status" aria-label="Board visible summary">
                        {tasks.length} of {projectTasks.length} tasks visible
                      </p>
                      {onOtherPage ? <p>Matching tasks are on another page.</p> : null}
                      <p id={`board-keyboard-help-${project.id}`}>Use status buttons or the status selector to move tasks without dragging.</p>
                    </>
                  ) : null}
                  {projection.mode === 'table' ? (
                    <TaskTableView projectName={project.name} rows={projection.rows} interaction={compactInteraction} />
                  ) : projection.mode === 'timeline' ? (
                    <TaskTimelineView projectName={project.name} items={projection.items} interaction={compactInteraction} />
                  ) : projection.mode === 'calendar' ? (
                    <TaskCalendarView focus={calendarMonths.get(project.id) ?? ''}
                      setFocus={month => changeCalendarMonth(project.id, month)}
                      onDueDate={onChangeTaskDueDate} sections={projection.sections} interaction={compactInteraction} />
                  ) : projection.mode === 'gantt' ? (
                    <GanttProjectOverview projectName={project.name} tasks={tasks} relationships={relationships}
                      gantt={gantt} interaction={compactInteraction} />
                  ) : projection.mode === 'board' && boardField ? (
                    <WorkflowBoard field={boardField} tasks={tasks} projectName={project.name} renderTask={renderTask}
                      onChangeTaskCustomFieldValue={onChangeTaskCustomFieldValue} endDrag={board.endDrag} announce={board.setMessage} />
                  ) : projection.mode === 'board' ? (
                    <ul className="task-board" aria-label={`Board for ${project.name}`}>
                      {projection.columns.map(column => (
                        <BoardColumn key={column.key} projectId={project.id} status={column.key}
                          count={column.tasks.length} interaction={board}>
                          {column.tasks.map(renderTask)}
                        </BoardColumn>
                      ))}
                    </ul>
                  ) : (
                    <>
                    {!bulkSelectionMode ? (
                      <div className="list-labels" aria-hidden="true">
                        <span>Task name</span><span>Status</span><span>Priority</span><span>Start date</span><span>Due date</span>
                      </div>
                    ) : null}
                    <ul>
                      {projection.groups.flatMap(bucket => [
                        taskGroup !== 'none' ? <li key={`group:${bucket.key}`}><h3>{bucket.label}</h3></li> : null,
                        ...bucket.tasks.map(renderTask),
                      ])}
                    </ul>
                    </>
                  )}
                </>
              )}
              <WorkspaceProjectManagement project={project} activeProjects={activeProjects}
                color={viewPreferences.projectColors?.[project.id]}
                onColorChange={color => {
                  const next = { ...viewPreferences.projectColors }
                  if (color) {next[project.id] = color}
                  else {delete next[project.id]}
                  updatePreferences({ projectColors: next })
                }}
                areas={areas} projectLists={projectLists} listCounts={index.listCounts}
                projectEditing={hierarchy.project} listEditing={hierarchy.list}
                onChangeProjectArea={onChangeProjectArea} onDeleteTaskList={onDeleteTaskList}
                onMoveTaskList={onMoveTaskList} onMoveTaskListBefore={onMoveTaskListBefore}
                onMoveTaskListAfter={onMoveTaskListAfter} onMoveProject={onMoveProject}
                onMoveProjectBefore={onMoveProjectBefore} onMoveProjectAfter={onMoveProjectAfter}
                onArchiveProject={onArchiveProject} onDeleteProject={onDeleteProject}
                onSaveProjectTemplate={onSaveProjectTemplate} reportError={setError}
                onProjectRemoved={projectId => {
                  if (effectiveProjectView === projectId) {updatePreferences({ projectView: 'all', listView: undefined })}
                }} />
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
          <h2>Archived projects</h2>
          <ul>
            {archivedProjects.map((project) => (
              <li key={project.id}>
                <span>{project.name}</span>
                {onRestoreProject ? (
                  <button
                    type="button"
                    onClick={() => onRestoreProject(project.id)}
                  >
                    Restore project {project.name}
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
      <dialog ref={help} className="workspace-setup shortcut-guide" aria-label="Keyboard shortcuts">
        <div className="settings-heading">
          <h2>Keyboard shortcuts</h2>
          <button type="button" aria-label="Close shortcuts" onClick={() => help.current?.close()}><WorkspaceIcon name="close" /></button>
        </div>
        <dl>
          <dt>Search tasks</dt><dd><kbd>/</kbd> or <kbd>Ctrl / ⌘ K</kbd></dd>
          <dt>New task</dt><dd><kbd>Shift N</kbd></dd>
          <dt>Toggle filters</dt><dd><kbd>Shift F</kbd></dd>
          <dt>Save description</dt><dd><kbd>Ctrl / ⌘ Enter</kbd></dd>
          <dt>Clear search or cancel rename</dt><dd><kbd>Esc</kbd></dd>
          <dt>Show shortcuts</dt><dd><kbd>?</kbd></dd>
        </dl>
      </dialog>
      <dialog ref={settings} id="workspace-setup" className="workspace-setup" aria-label="Workspace settings">
        <div className="settings-heading">
          <h2>Workspace settings</h2>
          <button type="button" aria-label="Close settings" onClick={() => settings.current?.close()}><WorkspaceIcon name="close" /></button>
        </div>
        {error ? <p>{error}</p> : null}
        <WorkspaceMetadataPanels
          areas={areas}
          activeProjects={activeProjects}
          customFields={customFields}
          people={people}
          tags={tags}
          setError={setError}
          clearTaskFieldDrafts={customFieldEditing.clearField}
          onAddCustomFieldOption={onAddCustomFieldOption}
          onChangeCustomFieldType={onChangeCustomFieldType}
          onConfigureCustomFieldFormula={onConfigureCustomFieldFormula}
          onCreateArea={onCreateArea}
          onCreateCustomField={onCreateCustomField}
          onCreatePerson={onCreatePerson}
          onCreateTag={onCreateTag}
          onDeleteArea={onDeleteArea}
          onDeleteCustomField={onDeleteCustomField}
          onDeleteCustomFieldOption={onDeleteCustomFieldOption}
          onDeletePerson={onDeletePerson}
          onDeleteTag={onDeleteTag}
          onMoveArea={onMoveArea}
          onRenameArea={onRenameArea}
          onRenameCustomField={onRenameCustomField}
          onRenameCustomFieldOption={onRenameCustomFieldOption}
          onRenamePerson={onRenamePerson}
          onRenameTag={onRenameTag}
        />
      </dialog>
      {selectedTask ? (
        <TaskDetailPanel task={selectedTask} people={people} tags={tags} customFields={customFields}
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
              {taskViewMode === 'gantt' ? (
                <GanttScheduleEditor
                  task={selectedTask} gantt={gantt} onChangeTaskMilestone={onChangeTaskMilestone}
                  onCaptureTaskGanttBaseline={onCaptureTaskGanttBaseline} />
              ) : null}
              <TaskWorkItemControls {...taskWorkItemProps(selectedTask)} />
            </section>
          ) : null}
        </TaskDetailPanel>
      ) : null}
    </main>
    </>
  )
}
