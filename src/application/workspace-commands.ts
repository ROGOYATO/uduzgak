import { createTrackedWorkspaceEdit } from './tracked-workspace-edit'
import type { WorkspaceStore } from './workspace-store'
import type { WorkspaceRuntime, WorkspaceCommands } from './workspace-command-contract'
import { createPageCommands } from './workspace-page-commands'
import { createMetadataCommands } from './workspace-metadata-commands'
import { createProjectsAndTemplatesCommands } from './workspace-projects-and-templates-commands'
import { createTasksCommands } from './workspace-tasks-commands'

export type { WorkspaceRuntime, WorkspaceCommands } from './workspace-command-contract'

export function createWorkspaceCommands(
  store: WorkspaceStore,
  runtime: WorkspaceRuntime,
): WorkspaceCommands {
  const edits = createTrackedWorkspaceEdit(store)
  const dispatchTracked = edits.dispatch

  return {
    ...createPageCommands(store, runtime),
    ...createMetadataCommands(store, runtime, dispatchTracked),
    ...createProjectsAndTemplatesCommands(store, runtime, dispatchTracked),
    ...createTasksCommands(store, runtime, edits),
  }
}
