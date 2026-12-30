import { inFolder } from '../domain/page-folder'
import { createChecklistItem } from '../domain/checklist'
import { createCustomField } from '../domain/custom-field'

import type { CustomFieldOption } from '../domain/custom-field'

import { createArea } from '../domain/area'
import { createPerson } from '../domain/person'
import { createTaskList } from '../domain/task-list'
import { createTaskRelationship } from '../domain/task-relationship'
import { createTag } from '../domain/tag'
import type { WorkspaceCommands, WorkspaceRuntime } from './workspace-command-contract'
import type { WorkspaceStore } from './workspace-store'
import type { ActivityTrackableWorkspaceAction } from '../domain/workspace'

type Commands = Pick<WorkspaceCommands,
  | 'addTaskRelationship'
  | 'deleteTaskRelationship'
  | 'addCustomField'
  | 'renameCustomField'
  | 'changeCustomFieldType'
  | 'deleteCustomField'
  | 'configureCustomFieldFormula'
  | 'addCustomFieldOption'
  | 'renameCustomFieldOption'
  | 'deleteCustomFieldOption'
  | 'changeTaskCustomFieldValue'
  | 'changeTasksCustomFieldValue'
  | 'addPerson'
  | 'renamePerson'
  | 'deletePerson'
  | 'assignTaskAssignee'
  | 'removeTaskAssignee'
  | 'changeTasksAssignee'
  | 'addTag'
  | 'renameTag'
  | 'deleteTag'
  | 'assignTaskTag'
  | 'removeTaskTag'
  | 'changeTasksTag'
  | 'addArea'
  | 'moveArea'
  | 'renameArea'
  | 'deleteArea'
  | 'changeProjectArea'
  | 'addTaskList'
  | 'moveTaskListBefore'
  | 'moveTaskListAfter'
  | 'moveTaskList'
  | 'renameTaskList'
  | 'deleteTaskList'
  | 'changeTaskList'
  | 'changeTasksList'
  | 'moveChecklistItem'
  | 'addChecklistItem'
  | 'renameChecklistItem'
  | 'changeChecklistItemCompleted'
  | 'deleteChecklistItem'
>

export function createMetadataCommands(
  store: WorkspaceStore,
  runtime: WorkspaceRuntime,
  dispatchTracked: (action: ActivityTrackableWorkspaceAction, occurredAt: string) => void,
): Commands {
  return {
    addTaskRelationship(type, sourceTaskId, targetTaskId) {
      const relationship = createTaskRelationship({
        id: runtime.nextId(),
        type,
        sourceTaskId,
        targetTaskId,
        now: runtime.now(),
      })

      store.dispatch({
        type: 'relationship/added',
        relationship,
      })

      return relationship
    },

    deleteTaskRelationship(relationshipId) {
      store.dispatch({
        type: 'relationship/deleted',
        relationshipId,
      })
    },

    addCustomField(name, type) {
      const field = createCustomField({
        id: runtime.nextId(),
        name,
        type,
        now: runtime.now(),
      })

      store.dispatch({
        type: 'customField/added',
        field,
      })

      return field
    },

    renameCustomField(fieldId, name) {
      store.dispatch({
        type: 'customField/nameChanged',
        fieldId,
        name,
      })
    },

    changeCustomFieldType(fieldId, nextType) {
      const field = store.getState().customFields?.find(
        (candidate) => candidate.id === fieldId,
      )

      if (!field) {
        throw new Error('Cannot change type of a missing custom field')
      }

      if (field.type === nextType) {
        return
      }

      store.dispatch({
        type: 'customField/typeChanged',
        fieldId,
        nextType,
      })
    },

    deleteCustomField(fieldId) {
      store.dispatch({
        type: 'customField/deleted',
        fieldId,
      })
    },

    configureCustomFieldFormula(fieldId, formula) {
      store.dispatch({
        type: 'customField/formulaChanged',
        fieldId,
        formula,
      })
    },

    addCustomFieldOption(fieldId, name) {
      const option: CustomFieldOption = {
        id: runtime.nextId().trim(),
        name: name.trim(),
      }

      if (!option.id) {
        throw new Error('Custom field option id is required')
      }

      if (!option.name) {
        throw new Error('Custom field option name is required')
      }

      store.dispatch({
        type: 'customField/optionAdded',
        fieldId,
        option,
      })

      return option
    },

    renameCustomFieldOption(fieldId, optionId, name) {
      store.dispatch({
        type: 'customField/optionNameChanged',
        fieldId,
        optionId,
        name,
      })
    },

    deleteCustomFieldOption(fieldId, optionId) {
      store.dispatch({
        type: 'customField/optionDeleted',
        fieldId,
        optionId,
      })
    },

    changeTaskCustomFieldValue(taskId, fieldId, value) {
      store.dispatch({
        type: 'task/customFieldValueChanged',
        taskId,
        fieldId,
        value,
      })
    },

    changeTasksCustomFieldValue(taskIds, fieldId, value) {
      store.dispatch({
        type: 'task/customFieldValueChangedBulk',
        taskIds: [...taskIds],
        fieldId,
        value,
      })
    },

    addPerson(name) {
      const person = createPerson({
        id: runtime.nextId(),
        name,
        now: runtime.now(),
      })

      store.dispatch({
        type: 'person/added',
        person,
      })

      return person
    },

    renamePerson(personId, name) {
      store.dispatch({
        type: 'person/nameChanged',
        personId,
        name,
      })
    },

    deletePerson(personId) {
      store.dispatch({
        type: 'person/deleted',
        personId,
      })
    },

    assignTaskAssignee(taskId, personId) {
      store.dispatch({
        type: 'task/assigneeAdded',
        taskId,
        personId,
      })
    },

    removeTaskAssignee(taskId, personId) {
      store.dispatch({
        type: 'task/assigneeRemoved',
        taskId,
        personId,
      })
    },

    changeTasksAssignee(taskIds, personId, assigned) {
      store.dispatch({
        type: 'task/assigneeChangedBulk',
        taskIds: [...taskIds],
        personId,
        assigned,
      })
    },

    addTag(name) {
      const tag = createTag({
        id: runtime.nextId(),
        name,
        now: runtime.now(),
      })

      store.dispatch({
        type: 'tag/added',
        tag,
      })

      return tag
    },

    renameTag(tagId, name) {
      store.dispatch({
        type: 'tag/nameChanged',
        tagId,
        name,
      })
    },

    deleteTag(tagId) {
      store.dispatch({
        type: 'tag/deleted',
        tagId,
      })
    },

    assignTaskTag(taskId, tagId) {
      store.dispatch({
        type: 'task/tagAdded',
        taskId,
        tagId,
      })
    },

    removeTaskTag(taskId, tagId) {
      store.dispatch({
        type: 'task/tagRemoved',
        taskId,
        tagId,
      })
    },

    changeTasksTag(taskIds, tagId, assigned) {
      store.dispatch({
        type: 'task/tagChangedBulk',
        taskIds: [...taskIds],
        tagId,
        assigned,
      })
    },

    addArea(name) {
      const area = createArea({
        id: runtime.nextId(),
        name,
        now: runtime.now(),
      })

      store.dispatch({
        type: 'area/added',
        area,
      })

      return area
    },

    moveArea(areaId, direction) {
      store.dispatch({
        type: 'area/moved',
        areaId,
        direction,
      })
    },

    renameArea(areaId, name) {
      store.dispatch({
        type: 'area/nameChanged',
        areaId,
        name,
      })
    },

    deleteArea(areaId) {
      store.dispatch({
        type: 'area/deleted',
        areaId,
      })
    },

    changeProjectArea(projectId, areaId) {
      store.dispatch({
        type: 'project/areaChanged',
        projectId,
        areaId,
      })
    },

    addTaskList(projectId, name, folder) {
      const list = inFolder(createTaskList({
        id: runtime.nextId(),
        projectId,
        name,
        now: runtime.now(),
      }), folder)

      store.dispatch({
        type: 'list/added',
        list,
      })

      return list
    },

    moveTaskListBefore(listId,targetListId) {
      store.dispatch({type:'list/reordered',listId,targetListId,placement:'before'})
    },
    moveTaskListAfter(listId,targetListId) {
      store.dispatch({type:'list/reordered',listId,targetListId,placement:'after'})
    },
    moveTaskList(listId, direction) {
      store.dispatch({
        type: 'list/moved',
        listId,
        direction,
      })
    },

    renameTaskList(listId, name) {
      store.dispatch({
        type: 'list/nameChanged',
        listId,
        name,
      })
    },

    deleteTaskList(listId) {
      store.dispatch({
        type: 'list/deleted',
        listId,
      })
    },

    changeTaskList(taskId, listId) {
      dispatchTracked(
        {
          type: 'task/listChanged',
          taskId,
          listId,
        },
        runtime.now(),
      )
    },

    changeTasksList(taskIds, listId) {
      dispatchTracked(
        {
          type: 'task/listChangedBulk',
          taskIds: [...taskIds],
          listId,
        },
        runtime.now(),
      )
    },

    moveChecklistItem(taskId, itemId, direction) {
      store.dispatch({
        type: 'task/checklistItemMoved',
        taskId,
        itemId,
        direction,
      })
    },

    addChecklistItem(taskId, text) {
      const item = createChecklistItem({
        id: runtime.nextId(),
        text,
      })

      store.dispatch({
        type: 'task/checklistItemAdded',
        taskId,
        item,
      })

      return item
    },

    renameChecklistItem(taskId, itemId, text) {
      store.dispatch({
        type: 'task/checklistItemTextChanged',
        taskId,
        itemId,
        text,
      })
    },

    changeChecklistItemCompleted(taskId, itemId, completed) {
      store.dispatch({
        type: 'task/checklistItemCompletedChanged',
        taskId,
        itemId,
        completed,
      })
    },

    deleteChecklistItem(taskId, itemId) {
      store.dispatch({
        type: 'task/checklistItemDeleted',
        taskId,
        itemId,
      })
    },
  }
}
