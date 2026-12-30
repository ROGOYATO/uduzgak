import { unlinkKnowledgeDocumentFromProject } from './knowledge-document'
import { renameTaskList } from './task-list'
import { moveItemWithinGroup, moveItemBeforePeer, moveItemAfterPeer } from './manual-order'
import {
  archiveProject,
  moveProjectToArea,
  renameProject,
  restoreProject,
  setProjectDescription,
} from './project'
import type { WorkspaceState, WorkspaceBaseAction } from './workspace-model'
import {
  createsDependencyCycle,
  removeGoalTaskLinksForDeletedTasks,
} from './workspace-reducer-helpers'

type reduceStructureAction = Extract<
  WorkspaceBaseAction,
  { type:
    | 'list/added'
    | 'list/nameChanged'
    | 'list/moved'
    | 'list/reordered'
    | 'list/deleted'
    | 'relationship/added'
    | 'relationship/deleted'
    | 'projectTemplate/added'
    | 'projectTemplate/deleted'
    | 'projectTemplate/instantiated'
    | 'taskTemplate/added'
    | 'taskTemplate/deleted'
    | 'taskTemplate/instantiated'
    | 'project/added'
    | 'project/archived'
    | 'project/restored'
    | 'project/nameChanged'
    | 'project/descriptionChanged'
    | 'project/areaChanged'
    | 'project/moved'
    | 'project/reordered'
    | 'project/deleted'
  }
>

export function reduceStructure(
  state: WorkspaceState,
  action: reduceStructureAction,
): WorkspaceState {
  switch (action.type) {
    case 'list/added': {
      const projectExists = state.projects.some(
        (project) => project.id === action.list.projectId,
      )

      if (!projectExists) {
        throw new Error('Cannot add a list to a missing project')
      }

      return {
        ...state,
        lists: [...(state.lists ?? []), action.list],
      }
    }

    case 'list/nameChanged':
      return {
        ...state,
        lists: (state.lists ?? []).map((list) =>
          list.id === action.listId
            ? renameTaskList(list, action.name)
            : list,
        ),
      }

    case 'list/moved':
      return {
        ...state,
        lists: moveItemWithinGroup(
          state.lists ?? [],
          action.listId,
          action.direction,
          (candidate, target) =>
            candidate.projectId === target.projectId,
        ),
      }

    case 'list/reordered': {
      if (action.placement !== 'before' && action.placement !== 'after') {throw new Error('Invalid List drop placement')}
      const source=(state.lists??[]).find(l=>l.id===action.listId)
      const target=(state.lists??[]).find(l=>l.id===action.targetListId)
      if (!source || !target || source.id===target.id || source.projectId!==target.projectId) {throw new Error('Cannot reorder Lists outside the same Project')}
      const fn=action.placement==='before' ? moveItemBeforePeer : moveItemAfterPeer
      return {...state,lists:fn(state.lists??[],source.id,target.id,(a,b)=>a.projectId===b.projectId)}
    }

    case 'list/deleted':
      return {
        ...state,
        lists: (state.lists ?? []).filter(
          (list) => list.id !== action.listId,
        ),
        tasks: state.tasks.map((task) => {
          if (task.listId !== action.listId) {
            return task
          }

          const next = { ...task }
          delete next.listId
          return next
        }),
      }

    case 'relationship/added': {
      if (
        action.relationship.sourceTaskId ===
        action.relationship.targetTaskId
      ) {
        throw new Error('A task cannot relate to itself')
      }

      const sourceExists = state.tasks.some(
        (task) => task.id === action.relationship.sourceTaskId,
      )
      const targetExists = state.tasks.some(
        (task) => task.id === action.relationship.targetTaskId,
      )

      if (!sourceExists || !targetExists) {
        throw new Error('Cannot relate a missing task')
      }

      const duplicate = (state.relationships ?? []).some((relationship) => {
        if (relationship.type !== action.relationship.type) {
          return false
        }

        if (relationship.type === 'related') {
          return (
            (relationship.sourceTaskId === action.relationship.sourceTaskId &&
              relationship.targetTaskId === action.relationship.targetTaskId) ||
            (relationship.sourceTaskId === action.relationship.targetTaskId &&
              relationship.targetTaskId === action.relationship.sourceTaskId)
          )
        }

        return (
          relationship.sourceTaskId === action.relationship.sourceTaskId &&
          relationship.targetTaskId === action.relationship.targetTaskId
        )
      })

      if (duplicate) {
        throw new Error('Cannot add a duplicate task relationship')
      }

      if (
        action.relationship.type === 'blocks' &&
        createsDependencyCycle(
          state.relationships ?? [],
          action.relationship.sourceTaskId,
          action.relationship.targetTaskId,
        )
      ) {
        throw new Error('Cannot create a dependency cycle')
      }

      return {
        ...state,
        relationships: [
          ...(state.relationships ?? []),
          action.relationship,
        ],
      }
    }

    case 'relationship/deleted': {
      const relationships = (state.relationships ?? []).filter(
        (relationship) => relationship.id !== action.relationshipId,
      )
      const next = { ...state }

      if (relationships.length === 0) {
        delete next.relationships
      } else {
        next.relationships = relationships
      }

      return next
    }

    case 'projectTemplate/added':
      return {
        ...state,
        projectTemplates: [
          ...(state.projectTemplates ?? []),
          action.template,
        ],
      }

    case 'projectTemplate/deleted': {
      const projectTemplates = (state.projectTemplates ?? []).filter(
        (template) => template.id !== action.templateId,
      )
      const next = { ...state }

      if (projectTemplates.length === 0) {
        delete next.projectTemplates
      } else {
        next.projectTemplates = projectTemplates
      }

      return next
    }

    case 'projectTemplate/instantiated':
      return {
        ...state,
        projects: [...state.projects, action.project],
        lists: [...(state.lists ?? []), ...action.lists],
        tasks: [...state.tasks, ...action.tasks],
      }

    case 'taskTemplate/added':
      return {
        ...state,
        taskTemplates: [...(state.taskTemplates ?? []), action.template],
      }

    case 'taskTemplate/deleted': {
      const taskTemplates = (state.taskTemplates ?? []).filter(
        (template) => template.id !== action.templateId,
      )
      const next = { ...state }

      if (taskTemplates.length === 0) {
        delete next.taskTemplates
      } else {
        next.taskTemplates = taskTemplates
      }

      return next
    }

    case 'taskTemplate/instantiated':
      return {
        ...state,
        tasks: [...state.tasks, ...action.tasks],
      }

    case 'project/added':
      return {
        ...state,
        projects: [...state.projects, action.project],
      }

    case 'project/archived':
      return {
        ...state,
        projects: state.projects.map((project) =>
          project.id === action.projectId
            ? archiveProject(project, action.archivedAt)
            : project,
        ),
      }

    case 'project/restored':
      return {
        ...state,
        projects: state.projects.map((project) =>
          project.id === action.projectId
            ? restoreProject(project)
            : project,
        ),
      }

    case 'project/nameChanged':
      return {
        ...state,
        projects: state.projects.map((project) =>
          project.id === action.projectId
            ? renameProject(project, action.name)
            : project,
        ),
      }

    case 'project/descriptionChanged':
      return {
        ...state,
        projects: state.projects.map((project) =>
          project.id === action.projectId
            ? setProjectDescription(project, action.description)
            : project,
        ),
      }

    case 'project/areaChanged': {
      if (
        action.areaId !== null &&
        !(state.areas ?? []).some((area) => area.id === action.areaId)
      ) {
        throw new Error('Cannot move a project to a missing area')
      }

      return {
        ...state,
        projects: state.projects.map((project) =>
          project.id === action.projectId
            ? moveProjectToArea(project, action.areaId)
            : project,
        ),
      }
    }

    case 'project/moved':
      return {
        ...state,
        projects: moveItemWithinGroup(
          state.projects,
          action.projectId,
          action.direction,
          (candidate, target) =>
            candidate.areaId === target.areaId,
        ),
      }

    case 'project/reordered': {
      if (action.placement !== 'before' && action.placement !== 'after') {throw new Error('Invalid Project drop placement')}
      const source = state.projects.find(p => p.id === action.projectId)
      const target = state.projects.find(p => p.id === action.targetProjectId)
      if (!source || !target || source.id === target.id || source.areaId !== target.areaId) {throw new Error('Cannot reorder Projects outside the same Area')}
      const fn = action.placement === 'before' ? moveItemBeforePeer : moveItemAfterPeer
      return {...state, projects: fn(state.projects, source.id, target.id, (a,b)=>a.areaId === b.areaId)}
    }

    case 'project/deleted': {
      const deletedTaskIds = new Set(
        state.tasks
          .filter((task) => task.projectId === action.projectId)
          .map((task) => task.id),
      )
      const relationships = (state.relationships ?? []).filter(
        (relationship) =>
          !deletedTaskIds.has(relationship.sourceTaskId) &&
          !deletedTaskIds.has(relationship.targetTaskId),
      )
      const next: WorkspaceState = {
        ...state,
        projects: state.projects.filter(
          (project) => project.id !== action.projectId,
        ),
        tasks: state.tasks.filter(
          (task) => task.projectId !== action.projectId,
        ),
      }

      if (state.filePlaces) {next.filePlaces = state.filePlaces.filter(item => item.projectId !== action.projectId)}
      if (state.folders) {next.folders = state.folders.filter(folder => folder.projectId !== action.projectId)}
      if (state.knowledgeDocuments !== undefined) {
        next.knowledgeDocuments = state.knowledgeDocuments.map((document) =>
          document.projectId === action.projectId
            ? unlinkKnowledgeDocumentFromProject(document)
            : document,
        )
      }

      if (state.goals !== undefined) {
        next.goals = removeGoalTaskLinksForDeletedTasks(state.goals, deletedTaskIds)
      }

      if (state.areas === undefined || state.areas.length === 0) {
        delete next.areas
      }

      if (state.lists === undefined || state.lists.length === 0) {
        delete next.lists
      } else {
        next.lists = state.lists.filter(
          (list) => list.projectId !== action.projectId,
        )
      }

      if (state.relationships !== undefined) {
        if (relationships.length === 0) {
          delete next.relationships
        } else {
          next.relationships = relationships
        }
      }

      return next
    }
  }
}
