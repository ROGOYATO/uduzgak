import { useState } from 'react'
import { selectValue, taskStatuses, taskPriorities } from './select-value'
import type { Task, TaskPriority, TaskStatus } from './domain/task'
import type { CustomFieldValue } from './domain/custom-field'
import type { WorkspaceState } from './domain/workspace'
import type { useTaskBulkSelection } from './useTaskBulkSelection'

export interface BulkTaskCommands {
  onChangeTasksStatus?: (taskIds: Array<string>, status: TaskStatus) => void | boolean
  onChangeTasksPriority?: (taskIds: Array<string>, priority: TaskPriority) => void | boolean
  onChangeTasksTag?: (taskIds: Array<string>, tagId: string, assigned: boolean) => void | boolean
  onChangeTasksAssignee?: (taskIds: Array<string>, personId: string, assigned: boolean) => void | boolean
  onChangeTasksStartDate?: (taskIds: Array<string>, startDate: string | null) => void | boolean
  onChangeTasksDueDate?: (taskIds: Array<string>, dueDate: string | null) => void | boolean
  onChangeTasksCustomFieldValue?: (taskIds: Array<string>, fieldId: string, value: CustomFieldValue | null) => void | boolean
  onChangeTasksProject?: (taskIds: Array<string>, projectId: string) => void | boolean
  onChangeTasksList?: (taskIds: Array<string>, listId: string | null) => void | boolean
  onArchiveTasks?: (taskIds: Array<string>) => void | boolean
  onDeleteTasks?: (taskIds: Array<string>) => void | boolean
}

interface BulkTaskActionsProps {
  bulk: ReturnType<typeof useTaskBulkSelection>
  onExit: () => void
  commands: BulkTaskCommands
  visibleTasks: Array<Task>
  projects: WorkspaceState['projects']
  lists: NonNullable<WorkspaceState['lists']>
  customFields: NonNullable<WorkspaceState['customFields']>
  tags: NonNullable<WorkspaceState['tags']>
  people: NonNullable<WorkspaceState['people']>
}

/** Bulk edit drafts live with their controls; selection remains shared by all views. */
export function BulkTaskActions({ bulk, onExit, commands, visibleTasks, projects, lists, customFields, tags, people }: BulkTaskActionsProps) {
  const { onChangeTasksStatus, onChangeTasksPriority, onChangeTasksTag, onChangeTasksAssignee, onChangeTasksStartDate, onChangeTasksDueDate, onChangeTasksCustomFieldValue, onChangeTasksProject, onChangeTasksList, onArchiveTasks, onDeleteTasks } = commands
  const [expanded, setExpanded] = useState(false)
  const [bulkStatus, setBulkStatus] = useState<TaskStatus>('todo')
  const [bulkPriority, setBulkPriority] = useState<TaskPriority>('normal')
  const [bulkStartDate, setBulkStartDate] = useState('')
  const [bulkDueDate, setBulkDueDate] = useState('')
  const [bulkTagId, setBulkTagId] = useState('')
  const [bulkPersonId, setBulkPersonId] = useState('')
  const [bulkCustomFieldId, setBulkCustomFieldId] = useState('')
  const [bulkCustomFieldValue, setBulkCustomFieldValue] = useState('')
  const [bulkCustomFieldChecked, setBulkCustomFieldChecked] = useState(false)
  const [bulkProjectId, setBulkProjectId] = useState('')
  const [bulkListId, setBulkListId] = useState('')
  const { deletePending: bulkDeletePending, setDeletePending: setBulkDeletePending } = bulk
  const { selected: selectedVisibleTaskIds, selectedSet: selectedVisibleTaskIdSet, run: runBulkAction } = bulk.active
  const selectedVisibleProjectIds = [
    ...new Set(
      visibleTasks
        .filter((task) => selectedVisibleTaskIdSet.has(task.id))
        .map((task) => task.projectId),
    ),
  ]
  const selectedVisibleProjectId =
    selectedVisibleProjectIds.length === 1
      ? selectedVisibleProjectIds[0] ?? null
      : null
  const compatibleBulkLists =
    selectedVisibleProjectId === null
      ? []
      : lists.filter((list) => list.projectId === selectedVisibleProjectId)
  const bulkListValue = compatibleBulkLists.some(
    (list) => list.id === bulkListId,
  )
    ? bulkListId
    : ''
  const editableBulkCustomFields = customFields.filter(
    (field) => field.type !== 'formula',
  )
  const bulkCustomField =
    editableBulkCustomFields.find((field) => field.id === bulkCustomFieldId) ??
    null

  return (
    <>
      <header className="bulk-head">
        <strong>Bulk edit</strong>
        <small role="status" aria-label="Bulk operation result">{bulk.notice}</small>
        <button type="button" className="bulk-exit" aria-label="Exit bulk selection mode" onClick={onExit}>Exit selection</button>
      </header>
      <div className={expanded ? "bulk-fields expanded" : "bulk-fields"}>

      {onChangeTasksStatus ? (
        <div className="bulk-action-field">
          <label htmlFor="bulk-task-status"><span className="sr">Bulk </span>status</label>
          <select
            id="bulk-task-status"
            value={bulkStatus}
            onChange={(event) =>
              selectValue(event.target.value, taskStatuses, setBulkStatus)
            }
          >
            <option value="todo">To do</option>
            <option value="doing">Doing</option>
            <option value="done">Done</option>
          </select>
          <button aria-label="Apply bulk status"
            type="button"
            disabled={selectedVisibleTaskIds.length === 0}
            onClick={() =>
              runBulkAction(() =>
                onChangeTasksStatus(selectedVisibleTaskIds, bulkStatus),
              )
            }
          >
            Apply
          </button>
        </div>
      ) : null}

      {onChangeTasksPriority ? (
        <div className="bulk-action-field">
          <label htmlFor="bulk-task-priority"><span className="sr">Bulk </span>priority</label>
          <select
            id="bulk-task-priority"
            value={bulkPriority}
            onChange={(event) =>
              selectValue(event.target.value, taskPriorities, setBulkPriority)
            }
          >
            <option value="low">Low</option>
            <option value="normal">Normal</option>
            <option value="high">High</option>
          </select>
          <button aria-label="Apply bulk priority"
            type="button"
            disabled={selectedVisibleTaskIds.length === 0}
            onClick={() =>
              runBulkAction(() =>
                onChangeTasksPriority(selectedVisibleTaskIds, bulkPriority),
              )
            }
          >
            Apply
          </button>
        </div>
      ) : null}

      {onChangeTasksTag && tags.length > 0 ? (
        <div className="bulk-action-field">
          <label htmlFor="bulk-task-tag"><span className="sr">Bulk </span>tag</label>
          <select
            id="bulk-task-tag"
            value={bulkTagId}
            onChange={(event) => setBulkTagId(event.target.value)}
          >
            <option value="">Choose tag</option>
            {tags.map((tag) => (
              <option key={tag.id} value={tag.id}>
                {tag.name}
              </option>
            ))}
          </select>
          <button aria-label="Add bulk tag"
            type="button"
            disabled={selectedVisibleTaskIds.length === 0 || bulkTagId === ''}
            onClick={() =>
              runBulkAction(() =>
                onChangeTasksTag(selectedVisibleTaskIds, bulkTagId, true),
              )
            }
          >
            Add
          </button>
          <button aria-label="Remove bulk tag"
            type="button"
            disabled={selectedVisibleTaskIds.length === 0 || bulkTagId === ''}
            onClick={() =>
              runBulkAction(() =>
                onChangeTasksTag(selectedVisibleTaskIds, bulkTagId, false),
              )
            }
          >
            Remove
          </button>
        </div>
      ) : null}

      {onChangeTasksAssignee && people.length > 0 ? (
        <div className="bulk-action-field">
          <label htmlFor="bulk-task-assignee"><span className="sr">Bulk </span>assignee</label>
          <select
            id="bulk-task-assignee"
            value={bulkPersonId}
            onChange={(event) => setBulkPersonId(event.target.value)}
          >
            <option value="">Choose person</option>
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
          <button aria-label="Assign bulk person"
            type="button"
            disabled={selectedVisibleTaskIds.length === 0 || bulkPersonId === ''}
            onClick={() =>
              runBulkAction(() =>
                onChangeTasksAssignee(
                  selectedVisibleTaskIds,
                  bulkPersonId,
                  true,
                ),
              )
            }
          >
            Assign
          </button>
          <button aria-label="Unassign bulk person"
            type="button"
            disabled={selectedVisibleTaskIds.length === 0 || bulkPersonId === ''}
            onClick={() =>
              runBulkAction(() =>
                onChangeTasksAssignee(
                  selectedVisibleTaskIds,
                  bulkPersonId,
                  false,
                ),
              )
            }
          >
            Unassign
          </button>
        </div>
      ) : null}

      {onChangeTasksStartDate ? (
        <div className="bulk-action-field">
          <label htmlFor="bulk-task-start-date"><span className="sr">Bulk </span>start date</label>
          <input
            id="bulk-task-start-date"
            type="date"
            value={bulkStartDate}
            onChange={(event) => setBulkStartDate(event.target.value)}
          />
          <button aria-label="Apply bulk start date"
            type="button"
            disabled={
              selectedVisibleTaskIds.length === 0 || bulkStartDate === ''
            }
            onClick={() =>
              runBulkAction(() =>
                onChangeTasksStartDate(
                  selectedVisibleTaskIds,
                  bulkStartDate,
                ),
              )
            }
          >
            Apply
          </button>
          <button aria-label="Clear bulk start date"
            type="button"
            disabled={selectedVisibleTaskIds.length === 0}
            onClick={() =>
              runBulkAction(() =>
                onChangeTasksStartDate(selectedVisibleTaskIds, null),
              )
            }
          >
            Clear
          </button>
        </div>
      ) : null}

      {onChangeTasksDueDate ? (
        <div className="bulk-action-field">
          <label htmlFor="bulk-task-due-date"><span className="sr">Bulk </span>due date</label>
          <input
            id="bulk-task-due-date"
            type="date"
            value={bulkDueDate}
            onChange={(event) => setBulkDueDate(event.target.value)}
          />
          <button aria-label="Apply bulk due date"
            type="button"
            disabled={
              selectedVisibleTaskIds.length === 0 || bulkDueDate === ''
            }
            onClick={() =>
              runBulkAction(() =>
                onChangeTasksDueDate(
                  selectedVisibleTaskIds,
                  bulkDueDate,
                ),
              )
            }
          >
            Apply
          </button>
          <button aria-label="Clear bulk due date"
            type="button"
            disabled={selectedVisibleTaskIds.length === 0}
            onClick={() =>
              runBulkAction(() =>
                onChangeTasksDueDate(selectedVisibleTaskIds, null),
              )
            }
          >
            Clear
          </button>
        </div>
      ) : null}

      {onChangeTasksCustomFieldValue && editableBulkCustomFields.length > 0 ? (
        <div className="bulk-action-field">
          <label htmlFor="bulk-task-custom-field"><span className="sr">Bulk </span>custom field</label>
          <select
            id="bulk-task-custom-field"
            value={bulkCustomField?.id ?? ''}
            onChange={(event) => {
              setBulkCustomFieldId(event.target.value)
              setBulkCustomFieldValue('')
              setBulkCustomFieldChecked(false)
            }}
          >
            <option value="">Choose custom field</option>
            {editableBulkCustomFields.map((field) => (
              <option key={field.id} value={field.id}>
                {field.name}
              </option>
            ))}
          </select>

          {bulkCustomField?.type === 'select' ? (
            <>
              <label htmlFor="bulk-task-custom-field-select-value">
                Bulk custom field value
              </label>
              <select
                id="bulk-task-custom-field-select-value"
                value={bulkCustomFieldValue}
                onChange={(event) => setBulkCustomFieldValue(event.target.value)}
              >
                <option value="">No selection</option>
                {(bulkCustomField.options ?? []).map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </select>
            </>
          ) : bulkCustomField?.type === 'checkbox' ? (
            <>
              <label htmlFor="bulk-task-custom-field-checkbox-value">
                Bulk custom field value
              </label>
              <input
                id="bulk-task-custom-field-checkbox-value"
                type="checkbox"
                checked={bulkCustomFieldChecked}
                onChange={(event) =>
                  setBulkCustomFieldChecked(event.target.checked)
                }
              />
            </>
          ) : bulkCustomField ? (
            <>
              <label htmlFor="bulk-task-custom-field-value">
                Bulk custom field value
              </label>
              <input
                id="bulk-task-custom-field-value"
                type={
                  bulkCustomField.type === 'number'
                    ? 'number'
                    : bulkCustomField.type === 'date'
                      ? 'date'
                      : 'text'
                }
                value={bulkCustomFieldValue}
                onChange={(event) => setBulkCustomFieldValue(event.target.value)}
              />
            </>
          ) : null}

          <button aria-label="Apply bulk custom field"
            type="button"
            disabled={
              selectedVisibleTaskIds.length === 0 ||
              bulkCustomField === null ||
              ((bulkCustomField.type === 'number' ||
                bulkCustomField.type === 'date' ||
                bulkCustomField.type === 'select') &&
                bulkCustomFieldValue === '')
            }
            onClick={() => {
              if (!bulkCustomField) {
                return
              }

              const value: CustomFieldValue =
                bulkCustomField.type === 'checkbox'
                  ? bulkCustomFieldChecked
                  : bulkCustomField.type === 'number'
                    ? Number(bulkCustomFieldValue)
                    : bulkCustomFieldValue

              runBulkAction(() =>
                onChangeTasksCustomFieldValue(
                  selectedVisibleTaskIds,
                  bulkCustomField.id,
                  value,
                ),
              )
            }}
          >
            Apply
          </button>
          <button aria-label="Clear bulk custom field"
            type="button"
            disabled={
              selectedVisibleTaskIds.length === 0 || bulkCustomField === null
            }
            onClick={() => {
              if (!bulkCustomField) {
                return
              }

              runBulkAction(() =>
                onChangeTasksCustomFieldValue(
                  selectedVisibleTaskIds,
                  bulkCustomField.id,
                  null,
                ),
              )
            }}
          >
            Clear
          </button>
        </div>
      ) : null}

      {onChangeTasksProject ? (
        <div className="bulk-action-field">
          <label htmlFor="bulk-task-project"><span className="sr">Bulk </span>project</label>
          <select
            id="bulk-task-project"
            value={bulkProjectId}
            onChange={(event) => setBulkProjectId(event.target.value)}
          >
            <option value="">Choose project</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
          <button aria-label="Move selected tasks to project"
            type="button"
            disabled={
              selectedVisibleTaskIds.length === 0 || bulkProjectId === ''
            }
            onClick={() =>
              runBulkAction(() =>
                onChangeTasksProject(selectedVisibleTaskIds, bulkProjectId),
              )
            }
          >
            Move
          </button>
        </div>
      ) : null}

      {onChangeTasksList ? (
        <div className="bulk-action-field">
          <label htmlFor="bulk-task-list"><span className="sr">Bulk </span>list</label>
          <select
            id="bulk-task-list"
            value={bulkListValue}
            onChange={(event) => setBulkListId(event.target.value)}
          >
            <option value="">No list</option>
            {compatibleBulkLists.map((list) => (
              <option key={list.id} value={list.id}>
                {list.name}
              </option>
            ))}
          </select>
          <button aria-label="Apply bulk list"
            type="button"
            disabled={selectedVisibleTaskIds.length === 0}
            onClick={() =>
              runBulkAction(() =>
                onChangeTasksList(
                  selectedVisibleTaskIds,
                  bulkListValue || null,
                ),
              )
            }
          >
            Move
          </button>
          {selectedVisibleTaskIds.length > 0 &&
          selectedVisibleProjectId === null ? (
            <span>Only list clearing is available across projects.</span>
          ) : null}
        </div>
      ) : null}

      </div>
      <footer className="bulk-footer">
        <button type="button" className="bulk-more" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? "Fewer fields" : "More fields"}</button>
      {onArchiveTasks ? (
        <button aria-label="Archive selected tasks"
          type="button"
          disabled={selectedVisibleTaskIds.length === 0}
          onClick={() =>
            runBulkAction(() => onArchiveTasks(selectedVisibleTaskIds), 'Archived')
          }
        >
          Archive
        </button>
      ) : null}

      {onDeleteTasks ? (
        <div className="bulk-action-field">
          <button aria-label="Delete selected tasks"
            type="button"
            disabled={selectedVisibleTaskIds.length === 0}
            onClick={() => setBulkDeletePending(true)}
          >
            Delete
          </button>
          {bulkDeletePending && selectedVisibleTaskIds.length > 0 ? (
            <div role="group" aria-label="Confirm bulk task delete">
              <p>Delete {selectedVisibleTaskIds.length} selected tasks?</p>
              <button aria-label="Confirm delete selected tasks"
                type="button"
                onClick={() =>
                  runBulkAction(() => onDeleteTasks(selectedVisibleTaskIds), 'Deleted')
                }
              >
                Confirm delete
              </button>
              <button aria-label="Cancel bulk delete"
                type="button"
                onClick={() => setBulkDeletePending(false)}
              >
                Cancel
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      </footer>
    </>
  )
}
