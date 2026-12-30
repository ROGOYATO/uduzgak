import { inFolder } from '../domain/page-folder'
import { createProject, createProjectTemplate, instantiateProjectTemplate } from '../domain/project'
import { createTaskTemplate, instantiateTaskTemplate } from '../domain/task'
import type { WorkspaceCommands, WorkspaceRuntime } from './workspace-command-contract'
import type { WorkspaceStore } from './workspace-store'
import type { ActivityTrackableWorkspaceAction } from '../domain/workspace'

type Commands = Pick<WorkspaceCommands,
  | 'moveProjectBefore'
  | 'moveProjectAfter'
  | 'moveProject'
  | 'addProject'
  | 'saveProjectTemplate'
  | 'createProjectFromTemplate'
  | 'deleteProjectTemplate'
  | 'saveTaskTemplate'
  | 'createTaskFromTemplate'
  | 'deleteTaskTemplate'
>

export function createProjectsAndTemplatesCommands(
  store: WorkspaceStore,
  runtime: WorkspaceRuntime,
  dispatchTracked: (action: ActivityTrackableWorkspaceAction, occurredAt: string) => void,
): Commands {
  return {
    moveProjectBefore(projectId, targetProjectId) {
      store.dispatch({type:'project/reordered',projectId,targetProjectId,placement:'before'})
    },
    moveProjectAfter(projectId, targetProjectId) {
      store.dispatch({type:'project/reordered',projectId,targetProjectId,placement:'after'})
    },
    moveProject(projectId, direction) {
      store.dispatch({
        type: 'project/moved',
        projectId,
        direction,
      })
    },

    addProject(name, folder) {
      const project = inFolder(createProject({
        id: runtime.nextId(),
        name,
        now: runtime.now(),
      }), folder)

      store.dispatch({
        type: 'project/added',
        project,
      })

      return project
    },

    saveProjectTemplate(projectId, name) {
      const state = store.getState()
      const project = state.projects.find(
        (candidate) =>
          candidate.id === projectId && candidate.archivedAt === undefined,
      )

      if (!project) {
        throw new Error('Cannot template a missing or archived project')
      }

      const template = createProjectTemplate({
        id: runtime.nextId(),
        name,
        now: runtime.now(),
        project,
        lists: state.lists ?? [],
        tasks: state.tasks,
      })

      store.dispatch({
        type: 'projectTemplate/added',
        template,
      })

      return template
    },

    createProjectFromTemplate(templateId) {
      const template = (store.getState().projectTemplates ?? []).find(
        (candidate) => candidate.id === templateId,
      )

      if (!template) {
        throw new Error('Cannot create a project from a missing template')
      }

      const now = runtime.now()
      const instance = instantiateProjectTemplate(template, {
        now,
        nextId: () => runtime.nextId(),
      })

      dispatchTracked(
        {
          type: 'projectTemplate/instantiated',
          ...instance,
        },
        now,
      )

      return instance.project
    },

    deleteProjectTemplate(templateId) {
      const exists = (store.getState().projectTemplates ?? []).some(
        (template) => template.id === templateId,
      )

      if (!exists) {
        throw new Error('Cannot delete a missing project template')
      }

      store.dispatch({
        type: 'projectTemplate/deleted',
        templateId,
      })
    },

    saveTaskTemplate(taskId, name) {
      const state = store.getState()
      const rootTask = state.tasks.find(
        (task) => task.id === taskId && task.archivedAt === undefined,
      )
      const project = rootTask
        ? state.projects.find(
            (candidate) =>
              candidate.id === rootTask.projectId &&
              candidate.archivedAt === undefined,
          )
        : undefined

      if (!rootTask || !project) {
        throw new Error('Cannot template a missing or archived task')
      }

      const template = createTaskTemplate({
        id: runtime.nextId(),
        name,
        now: runtime.now(),
        rootTask,
        tasks: state.tasks,
      })

      store.dispatch({
        type: 'taskTemplate/added',
        template,
      })

      return template
    },

    createTaskFromTemplate(templateId, projectId, listId) {
      const state = store.getState()
      const template = (state.taskTemplates ?? []).find(
        (candidate) => candidate.id === templateId,
      )
      const project = state.projects.find(
        (candidate) =>
          candidate.id === projectId && candidate.archivedAt === undefined,
      )

      if (!template) {
        throw new Error('Cannot create a task from a missing template')
      }

      if (!project) {
        throw new Error('Cannot create a task in a missing or archived project')
      }

      if (
        listId !== undefined &&
        !(state.lists ?? []).some(
          (list) => list.id === listId && list.projectId === projectId,
        )
      ) {
        throw new Error('Cannot create a task in an incompatible list')
      }

      const now = runtime.now()
      const instance = instantiateTaskTemplate(template, {
        projectId,
        listId,
        now,
        nextId: () => runtime.nextId(),
      })

      dispatchTracked(
        {
          type: 'taskTemplate/instantiated',
          tasks: instance.tasks,
        },
        now,
      )

      return instance.rootTask
    },

    deleteTaskTemplate(templateId) {
      const exists = (store.getState().taskTemplates ?? []).some(
        (template) => template.id === templateId,
      )

      if (!exists) {
        throw new Error('Cannot delete a missing task template')
      }

      store.dispatch({
        type: 'taskTemplate/deleted',
        templateId,
      })
    },
  }
}
