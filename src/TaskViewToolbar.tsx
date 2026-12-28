import { useState } from 'react'
import type { RefObject } from 'react'
import type { useTaskViewPreferences } from './useTaskViewPreferences'
import { useTaskMenu } from './useTaskMenu'
import type { TaskViewMode } from './domain/view-preferences'
import { isTaskViewMode } from './domain/view-preferences'
import { selectValue, taskStatuses, taskPriorities } from './select-value'

import { WorkspaceIcon } from './WorkspaceIcon'

const views = [
  { mode: 'list', alternate: 'table' },
  { mode: 'board' },
  { mode: 'calendar' },
  { mode: 'timeline', alternate: 'gantt' },
] as const

function label(mode: TaskViewMode) {
  return mode[0].toUpperCase() + mode.slice(1)
}

function LayoutChoice({ primary, alternate, current, onChange }: {
  primary: TaskViewMode
  alternate: TaskViewMode
  current: TaskViewMode
  onChange: (mode: TaskViewMode) => void
}) {
  const { open, trigger, panel, toggle, close } = useTaskMenu(undefined, 'start')
  const title = label(primary) + ' layouts'
  const active = current === alternate
  return (
    <>
      <button type="button" ref={trigger} className="layout-trigger" aria-label={title} aria-description={active ? label(alternate) + ' selected' : undefined}
        title={title} aria-expanded={open} onClick={toggle}>
        {active && <span>{label(alternate)}</span>}<WorkspaceIcon name="chevron" />
      </button>
      {open && <div ref={panel} className="task-action-options layout-options" role="group" aria-label={title}>
        {[primary, alternate].map(mode => (
          <button key={mode} type="button" aria-pressed={mode === current}
            onClick={() => {onChange(mode); close(true)}}>
            <WorkspaceIcon name={mode} />{label(mode)}
          </button>
        ))}
      </div>}
    </>
  )
}

interface TaskViewToolbarProps {
  resultCount: number
  onHelp: () => void
  view: ReturnType<typeof useTaskViewPreferences>
  taskSearchRef: RefObject<HTMLInputElement | null>
  showTaskFilters: boolean
  onToggleFilters: () => void
}

export function TaskViewToolbar({ resultCount, onHelp, view, taskSearchRef, showTaskFilters, onToggleFilters }: TaskViewToolbarProps) {
  const [filterSetName, setFilterSetName] = useState('')
  const [savedViewName, setSavedViewName] = useState('')
  const { preferences, update: updatePreferences, updateFilters: updateFilterSortPreferences,
    switchView: changeTaskViewMode, group: taskGroup, mode: taskViewMode, savedFilterSets, savedViews } = view
  const { query: searchQuery, status: statusFilter, priority: priorityFilter, dueDate: dueDateFilter, sort: taskSort } = preferences
  const { fields: filterableCustomFields, effectiveFilter: effectiveCustomFieldFilter, controlField: customFieldFilterControlField,
    controlValue: customFieldFilterControlValue, sortField: activeCustomFieldSortField } = view.custom
  function saveFilters() {
    if (view.saveFilterSet(filterSetName)) {setFilterSetName('')}
  }
  function saveView() {
    if (view.saveView(savedViewName)) {setSavedViewName('')}
  }

  const chips = [
    ...(statusFilter === 'all' ? [] : [{ name: 'Status', label: { todo: 'To do', doing: 'Doing', done: 'Done' }[statusFilter], clear: () => updateFilterSortPreferences({ status: 'all' }) }]),
    ...(priorityFilter === 'all' ? [] : [{ name: 'Priority', label: priorityFilter, clear: () => updateFilterSortPreferences({ priority: 'all' }) }]),
    ...(dueDateFilter === 'all' ? [] : [{ name: 'Dates', label: dueDateFilter === 'withDueDate' ? 'With due date' : 'Without due date', clear: () => updateFilterSortPreferences({ dueDate: 'all' }) }]),
    ...(effectiveCustomFieldFilter ? [{ name: 'Field', label: customFieldFilterControlField?.name ?? 'Custom field', clear: () => view.custom.selectField('') }] : []),
  ]
  return (
    <>
      <div className="view-bar">
        <div role="group" aria-label="Task views" className="view-switcher">
          {views.map(view => (
            <div key={view.mode} className="view-tab" data-active={taskViewMode === view.mode ||
              ('alternate' in view && taskViewMode === view.alternate)}>
              <button type="button" aria-pressed={taskViewMode === view.mode}
                onClick={() => changeTaskViewMode(view.mode)}>
                <WorkspaceIcon name={view.mode} />{label(view.mode)}
              </button>
              {'alternate' in view && <LayoutChoice primary={view.mode} alternate={view.alternate}
                current={taskViewMode} onChange={changeTaskViewMode} />}
            </div>
          ))}
        </div>
        <div className="workspace-toolbar" role="region" aria-label="Task toolbar">
          <div className="workspace-search-field">
            <label htmlFor="task-search">Search tasks</label>
            <small className="task-search-shortcut-hint">Press / to search tasks</small>
            <small className="task-search-shortcut-hint">Or use Ctrl+K / Cmd+K</small>
            <div className="workspace-search-input">
              <WorkspaceIcon name="search" />
              <input
                aria-keyshortcuts="/ Control+K Meta+K"
                id="task-search"
                placeholder="Search"
                type="search"
                enterKeyHint="search"
                ref={taskSearchRef}
                value={searchQuery}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    if (searchQuery !== '') {
                      updateFilterSortPreferences({ query: '' })
                    } else {
                      event.currentTarget.blur()
                    }
                  }
                }}
                onChange={(event) =>
                  updateFilterSortPreferences({ query: event.target.value })
                }
              />

              {!searchQuery && <kbd aria-hidden="true">/</kbd>}
              <button type="button" aria-label="Clear task search"  disabled={searchQuery === ''} onClick={() => {
                updateFilterSortPreferences({ query: '' })
                taskSearchRef.current?.focus()
              }}>
                <WorkspaceIcon name="close" />
              </button>
            </div>
          </div>
          <div className="workspace-filter-field">
            <label htmlFor="task-view">Task view</label>
            <select
              id="task-view"
              value={taskViewMode}
              onChange={event => {
                if (isTaskViewMode(event.target.value)) {changeTaskViewMode(event.target.value)}
              }}
            >
              {views.map(view => 'alternate' in view ? (
                <optgroup key={view.mode} label={label(view.mode) + ' layouts'}>
                  <option value={view.mode}>{label(view.mode)}</option>
                  <option value={view.alternate}>{label(view.alternate)}</option>
                </optgroup>
              ) : <option key={view.mode} value={view.mode}>{label(view.mode)}</option>)}
            </select>
          </div>
          {(savedViews.length > 0 || savedFilterSets.length > 0) && (
            <select aria-label="Quick access to saved views and filters" className="saved-picker" value="" onChange={event => {
              const key = event.target.value
              if (key.startsWith('view:')) {view.applyView(key.slice(5))}
              if (key.startsWith('set:')) {view.applyFilterSet(key.slice(4))}
            }}>
              <option value="" disabled>Saved</option>
              {savedViews.length > 0 && <optgroup label="Views">{savedViews.map(item =>
                <option key={item.name} value={`view:${item.name}`}>{item.name}</option>)}</optgroup>}
              {savedFilterSets.length > 0 && <optgroup label="Filters">{savedFilterSets.map(item =>
                <option key={item.name} value={`set:${item.name}`}>{item.name}</option>)}</optgroup>}
            </select>
          )}
          <div className="workspace-filter-field">
            <button type="button" aria-keyshortcuts="Shift+F" className="workspace-disclosure-button" aria-controls="workspace-filters"
              aria-label={showTaskFilters ? 'Hide task filters' : 'Show task filters'}
              aria-expanded={showTaskFilters} onClick={onToggleFilters}>
              <WorkspaceIcon name="filters" />
              <span>Filter</span>
            </button>
            {chips.length > 0 ? (
              <small>{chips.length} active {chips.length === 1 ? 'filter' : 'filters'}</small>
            ) : null}
          </div>
          <button type="button" className="shortcut-help" title="Keyboard shortcuts" aria-label="Keyboard shortcuts" aria-keyshortcuts="?" onClick={onHelp}>?</button>
        </div>
      </div>
      {(chips.length > 0 || searchQuery.trim()) && <div className="active-filters">
        <small aria-live="polite">{resultCount} {resultCount === 1 ? 'match' : 'matches'}</small>
        {chips.map(chip => <button type="button" key={chip.name} aria-label={`Remove ${chip.name.toLowerCase()} filter`} onClick={chip.clear}>
          {chip.name} · {chip.label}<WorkspaceIcon name="close" />
        </button>)}
      </div>}
      <div id="workspace-filters" role="region" aria-label="Task filters and sorting" className="workspace-filters" hidden={!showTaskFilters}>
        <div className="filter-heading"><strong>Filters and sorting</strong><button type="button" onClick={onToggleFilters}>Done</button></div>
        <div className="workspace-filter-grid">
          <div className="workspace-filter-field">
            <label htmlFor="task-status-filter">Filter by status</label>
            <select
              id="task-status-filter"
              value={statusFilter}
              onChange={(event) =>
                selectValue(event.target.value, ['all', ...taskStatuses] as const, status => updateFilterSortPreferences({ status }))
              }
            >
              <option value="all">All statuses</option>
              <option value="todo">To do</option>
              <option value="doing">Doing</option>
              <option value="done">Done</option>
            </select>
          </div>
          <div className="workspace-filter-field">
            <label htmlFor="task-priority-filter">Filter by priority</label>
            <select
              id="task-priority-filter"
              value={priorityFilter}
              onChange={(event) =>
                selectValue(event.target.value, ['all', ...taskPriorities] as const, priority => updateFilterSortPreferences({ priority }))
              }
            >
              <option value="all">All priorities</option>
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
            </select>
          </div>
          <div className="workspace-filter-field">
            <label htmlFor="custom-field-filter">Custom field filter</label>
            <select
              id="custom-field-filter"
              value={customFieldFilterControlField?.id ?? ''}
              onChange={event => view.custom.selectField(event.target.value)}
            >
              <option value="">No custom field filter</option>
              {filterableCustomFields.map((field) => (
                <option key={field.id} value={field.id}>
                  {field.name}
                </option>
              ))}
            </select>

            {customFieldFilterControlField?.type === 'select' ? (
              <label>
                Filter custom field {customFieldFilterControlField.name}
                <select
                  aria-label={`Filter custom field ${customFieldFilterControlField.name}`}
                  value={customFieldFilterControlValue}
                  onChange={event => view.custom.changeFilterValue(customFieldFilterControlField, event.target.value)}
                >
                  <option value="">Choose option</option>
                  {(customFieldFilterControlField.options ?? []).map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : customFieldFilterControlField?.type === 'checkbox' ? (
              <label>
                <input
                  type="checkbox"
                  aria-label={`Filter custom field ${customFieldFilterControlField.name}`}
                  checked={
                    effectiveCustomFieldFilter?.fieldId ===
                      customFieldFilterControlField.id &&
                    effectiveCustomFieldFilter.value === true
                  }
                  onChange={event => view.custom.changeFilterValue(customFieldFilterControlField, event.target.checked)}
                />
                Filter custom field {customFieldFilterControlField.name}
              </label>
            ) : customFieldFilterControlField ? (
              <label>
                Filter custom field {customFieldFilterControlField.name}
                <input
                  aria-label={`Filter custom field ${customFieldFilterControlField.name}`}
                  type={
                    customFieldFilterControlField.type === 'number'
                      ? 'number'
                      : customFieldFilterControlField.type === 'date'
                        ? 'date'
                        : 'text'
                  }
                  value={customFieldFilterControlValue}
                  onChange={event => view.custom.changeFilterValue(customFieldFilterControlField, event.target.value)}
                />
              </label>
            ) : null}
          </div>
          <div className="workspace-filter-field">
            <label htmlFor="task-due-date-filter">Filter by due date</label>
            <select
              id="task-due-date-filter"
              value={dueDateFilter}
              onChange={(event) =>
                selectValue(event.target.value, ['all', 'withDueDate', 'withoutDueDate'] as const, dueDate => updateFilterSortPreferences({ dueDate }))
              }
            >
              <option value="all">All due dates</option>
              <option value="withDueDate">With due date</option>
              <option value="withoutDueDate">Without due date</option>
            </select>
          </div>
          <div className="workspace-filter-field">
            <label htmlFor="task-sort">Sort tasks</label>
            <select
              id="task-sort"
              value={
                activeCustomFieldSortField
                  ? `custom:${activeCustomFieldSortField.id}`
                  : taskSort
              }
              onChange={(event) => {
                const value = event.target.value

                if (value.startsWith('custom:')) {
                  updateFilterSortPreferences({
                    customFieldSortFieldId: value.slice('custom:'.length),
                  })
                  return
                }

                selectValue(value, ['created', 'title', 'dueDate', 'priority', 'manual'] as const,
                  sort => updateFilterSortPreferences({ sort, customFieldSortFieldId: undefined }))
              }}
            >
              <option value="created">Created</option>
              <option value="title">Title</option>
              <option value="dueDate">Due date</option>
              <option value="priority">Priority</option>
              <option value="manual">Manual</option>
              {filterableCustomFields.map((field) => (
                <option key={field.id} value={`custom:${field.id}`}>
                  Custom field: {field.name}
                </option>
              ))}
            </select>
          </div>
          <div className="workspace-filter-field">
            <label htmlFor="task-group">Group tasks</label>
            <select
              id="task-group"
              value={taskGroup}
              onChange={(event) =>
                selectValue(event.target.value, ['none', 'status', 'priority', 'list'] as const, group => updatePreferences({ group }))
              }
            >
              <option value="none">None</option>
              <option value="status">Status</option>
              <option value="priority">Priority</option>
              <option value="list">List</option>
            </select>
          </div>
        </div>
        <div className="workspace-filter-reset">
          <button
            type="button"
            onClick={() => {
              view.clearFilters()
            }}
          >
            Clear task filters
          </button>

        </div>
        <div className="workspace-saved-views-grid">
          <div className="workspace-saved-views">
            <label htmlFor="filter-set-name">Filter set name</label>
            <input
              id="filter-set-name" placeholder="Give it a name" onKeyDown={event => {
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) {event.preventDefault(); saveFilters()}
              }}
              value={filterSetName}
              onChange={(event) => setFilterSetName(event.target.value)}
            />
            <button
              type="button"
              onClick={saveFilters}
            >
              Save current filters
            </button>

            {savedFilterSets.length > 0 ? (
              <section>
                <h2>Saved filter sets</h2>
                <ul>
                  {savedFilterSets.map((filterSet) => (
                    <li key={filterSet.name}>
                      <span>{filterSet.name}</span>
                      <button
                        type="button"
                        aria-label={`Apply saved filter set ${filterSet.name}`}
                        onClick={() => view.applyFilterSet(filterSet.name)}
                      >
                        Apply
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete saved filter set ${filterSet.name}`}
                        onClick={() => view.deleteFilterSet(filterSet.name)}
                      >
                        Delete
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
          <div className="workspace-saved-views">
            <label htmlFor="saved-view-name">Saved view name</label>
            <input
              id="saved-view-name" placeholder="Give it a name" onKeyDown={event => {
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) {event.preventDefault(); saveView()}
              }}
              value={savedViewName}
              onChange={(event) => setSavedViewName(event.target.value)}
            />
            <button
              type="button"
              onClick={saveView}
            >
              Save current view
            </button>

            {savedViews.length > 0 ? (
              <section>
                <h2>Saved views</h2>
                <ul>
                  {savedViews.map((savedView) => (
                    <li key={savedView.name}>
                      <span>{savedView.name}</span>
                      <button
                        type="button"
                        aria-label={`Apply saved view ${savedView.name}`}
                        onClick={() => view.applyView(savedView.name)}
                      >
                        Apply
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete saved view ${savedView.name}`}
                        onClick={() => view.deleteView(savedView.name)}
                      >
                        Delete
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        </div>
      </div>
    </>
  )
}
