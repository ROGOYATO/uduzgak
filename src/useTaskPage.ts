import { useMemo, useState } from 'react'
import type { CustomFieldDefinition } from './domain/custom-field'
import { summarizeTasks } from './domain/task-summary'
import { createTaskPage } from './domain/task-view-projections'
import { selectVisibleTasks } from './domain/visible-task-selection'
import type { deriveWorkspaceTaskIndex } from './domain/workspace-task-view-index'
import type { useTaskViewPreferences } from './useTaskViewPreferences'

export function useTaskPage(
  index: ReturnType<typeof deriveWorkspaceTaskIndex>,
  view: ReturnType<typeof useTaskViewPreferences>,
  customFields: Array<CustomFieldDefinition>,
) {
  const { preferences, mode, group } = view
  const { projectView, listView, query, status, priority, dueDate, sort } = preferences
  const { effectiveFilter, effectiveSort } = view.custom
  const effectiveProjectView = index.activeProjectIds.has(projectView) ? projectView : 'all'
  const focusedList = index.listsByProject.get(effectiveProjectView)?.find(list => list.id === listView)
  const visibleProjects = useMemo(() => effectiveProjectView === 'all'
    ? index.activeProjects
    : index.activeProjects.filter(project => project.id === effectiveProjectView),
  [index, effectiveProjectView])

  const scopedTasks = useMemo(() => {
    if (effectiveProjectView === 'all') {return index.activeTasks}
    const tasks = index.tasksByProject.get(effectiveProjectView) ?? []
    return focusedList ? tasks.filter(task => task.listId === focusedList.id) : tasks
  }, [index, effectiveProjectView, focusedList])

  const summaries = useMemo(() => new Map(visibleProjects.map(project => {
    const tasks = focusedList ? scopedTasks : index.tasksByProject.get(project.id) ?? []
    return [project.id, summarizeTasks(tasks)]
  })), [visibleProjects, index, focusedList, scopedTasks])

  const matches = useMemo(() => selectVisibleTasks(
    scopedTasks, { query, status, priority, dueDate, customField: effectiveFilter },
    sort, customFields, effectiveSort,
  ), [scopedTasks, query, status, priority, dueDate, effectiveFilter, sort, customFields, effectiveSort])

  const [request, setRequest] = useState({ preferences, number: 1 })
  const requestedPage = request.preferences === preferences ? request.number : 1
  const [calendarMonths, setCalendarMonths] = useState(new Map<string, string>())
  function changeCalendarMonth(projectId: string, month: string) {
    setRequest({ preferences, number: 1 })
    setCalendarMonths(current => {
      const next = new Map(current)
      if (month) {next.set(projectId, month)}
      else {next.delete(projectId)}
      return next
    })
  }

  const page = useMemo(() => {
    const result = createTaskPage({
      calendarMonths, mode, group, matches, projects: visibleProjects,
      listsByProject: index.listsByProject, requestedPage,
    })
    return {
      ...result,
      sections: result.sections.map(section => ({
        ...section, projectSummary: summaries.get(section.project.id) ?? summarizeTasks([]),
      })),
      visibleTaskIds: result.visibleTasks.map(task => task.id),
    }
  }, [calendarMonths, mode, group, matches, visibleProjects, index, requestedPage, summaries])

  return {
    ...page, effectiveProjectView, focusedList, visibleProjects, matchCount: matches.length,
    calendarMonths, changeCalendarMonth, changePage: (number: number) => setRequest({ preferences, number }),
  }
}
