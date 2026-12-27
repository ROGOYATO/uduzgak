import { useMemo, useRef, useState } from 'react'
import { createCustomFieldTaskFilter } from './domain/task-filter'
import type { CustomFieldTaskFilter } from './domain/task-filter'
import type { CustomFieldDefinition } from './domain/custom-field'
import { createCustomFieldTaskSort } from './domain/task-sort'
import {
  applyTaskFilterSet, applyTaskView, deleteTaskFilterSet, deleteTaskView,
  getTaskFilterSets, getSavedTaskViews, getTaskGroup, getTaskViewMode,
  saveTaskFilterSet, saveTaskView, switchTaskViewMode, updateTaskViewFilterSort,
  updateViewPreferences,
} from './domain/view-preferences'
import type { TaskViewFilterSortState, TaskViewMode, ViewPreferences } from './domain/view-preferences'
import { errorMessage } from './workspace-ui-error'

function resolveFilter(filter: CustomFieldTaskFilter | undefined, fields: Array<CustomFieldDefinition>) {
  if (!filter) {return undefined}
  const field = fields.find(candidate => candidate.id === filter.fieldId && candidate.type === filter.fieldType)
  if (!field) {return undefined}
  try {return createCustomFieldTaskFilter(field, filter.value)}
  catch {return undefined}
}

/** Owns per-view preference transitions, persistence and the custom filter editor. */
export function useTaskViewPreferences(
  initial: ViewPreferences,
  customFields: Array<CustomFieldDefinition>,
  onChange: ((preferences: ViewPreferences) => void) | undefined,
  reportError: (message: string | null) => void,
) {
  const [preferences, setPreferences] = useState(initial)
  const current = useRef(initial)
  const [fieldId, setFieldId] = useState(initial.customFieldFilter?.fieldId ?? '')
  const [drafts, setDrafts] = useState<Record<string, string>>(() => {
    const filter = initial.customFieldFilter
    return filter ? { [filter.fieldId]: String(filter.value) } : {}
  })

  function setDraft(id: string, value: string) {
    setDrafts(previous => ({ ...previous, [id]: value }))
  }

  function commit(next: ViewPreferences, syncEditor = false) {
    // Publish once in the event handler, not inside a React state updater.
    current.current = next
    setPreferences(next)
    if (syncEditor) {
      const filter = next.customFieldFilter
      setFieldId(filter?.fieldId ?? '')
      if (filter) {setDraft(filter.fieldId, String(filter.value))}
    }
    onChange?.(next)
  }

  function update(patch: Partial<ViewPreferences>) {
    commit(updateViewPreferences(current.current, patch))
  }

  function updateFilters(patch: Partial<TaskViewFilterSortState>) {
    commit(updateTaskViewFilterSort(current.current, patch))
  }

  function switchView(mode: TaskViewMode) {
    commit(switchTaskViewMode(current.current, mode), true)
  }

  const fields = useMemo(() => customFields.filter(field => field.type !== 'formula'), [customFields])
  const effectiveFilter = useMemo(() => resolveFilter(preferences.customFieldFilter, fields), [preferences.customFieldFilter, fields])
  const filterIsStale = preferences.customFieldFilter !== undefined && effectiveFilter === undefined
  const controlField = filterIsStale ? undefined : fields.find(field => field.id === fieldId)
  const sortField = fields.find(field => field.id === preferences.customFieldSortFieldId)

  const effectiveSort = useMemo(() => sortField ? createCustomFieldTaskSort(sortField.id) : undefined, [sortField])

  function clearCustomFilter() {
    updateFilters({ customFieldFilter: undefined })
    reportError(null)
  }

  function changeFilterValue(field: CustomFieldDefinition, value: string | boolean) {
    setDraft(field.id, String(value))
    if (typeof value === 'string' && value.trim() === '') {clearCustomFilter(); return}
    const normalized = field.type === 'number' ? Number(value) : value
    if (typeof normalized === 'number' && !Number.isFinite(normalized)) {clearCustomFilter(); return}
    try {
      updateFilters({ customFieldFilter: createCustomFieldTaskFilter(field, normalized) })
      reportError(null)
    } catch (error) {
      reportError(errorMessage(error))
    }
  }

  function selectField(id: string) {
    setFieldId(id)
    const field = fields.find(candidate => candidate.id === id)
    if (!field) {clearCustomFilter(); return}
    if (field.type === 'checkbox') {changeFilterValue(field, false); return}
    setDraft(id, '')
    clearCustomFilter()
  }

  function clearFilters() {
    setFieldId('')
    updateFilters({ query: '', status: 'all', priority: 'all', dueDate: 'all', customFieldFilter: undefined })
  }

  function savedAction(transform: (value: ViewPreferences) => ViewPreferences, syncEditor = false) {
    try {
      commit(transform(current.current), syncEditor)
      reportError(null)
      return true
    } catch (error) {
      reportError(errorMessage(error))
      return false
    }
  }

  return {
    preferences, update, updateFilters, switchView, clearFilters,
    group: getTaskGroup(preferences), mode: getTaskViewMode(preferences),
    savedFilterSets: getTaskFilterSets(preferences), savedViews: getSavedTaskViews(preferences),
    custom: {
      fields, effectiveFilter, controlField, selectField, changeFilterValue,
      controlValue: controlField
        ? drafts[controlField.id] ?? (effectiveFilter?.fieldId === controlField.id ? String(effectiveFilter.value) : '')
        : '',
      sortField,
      effectiveSort,
    },
    saveFilterSet: (name: string) => savedAction(value => saveTaskFilterSet(value, name)),
    applyFilterSet: (name: string) => savedAction(value => applyTaskFilterSet(value, name), true),
    deleteFilterSet: (name: string) => savedAction(value => deleteTaskFilterSet(value, name), true),
    saveView: (name: string) => savedAction(value => saveTaskView(value, name)),
    applyView: (name: string) => savedAction(value => applyTaskView(value, name), true),
    deleteView: (name: string) => savedAction(value => deleteTaskView(value, name)),
  }
}
