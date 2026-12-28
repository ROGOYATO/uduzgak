import type { ActivityTrackableWorkspaceAction } from '../domain/workspace'
import { workspaceReducer } from '../domain/workspace'
import type { WorkspaceStore } from './workspace-store'

export function createTrackedWorkspaceEdit(store: WorkspaceStore) {
  function prepare(action: ActivityTrackableWorkspaceAction, occurredAt: string) {
    const before = store.getState()
    const workspace = workspaceReducer(before, { type: 'workspace/taskActivityTracked', action, occurredAt })
    return {
      workspace,
      commit() {
        if (store.getState() !== before) {
          throw new Error('Workspace changed before the edit could be committed')
        }
        store.dispatch({
          type: 'workspace/editCommitted',
          workspace,
        })
      },
    }
  }

  function dispatch(action: ActivityTrackableWorkspaceAction, occurredAt: string) {
    prepare(action, occurredAt).commit()
  }

  return { prepare, dispatch }
}

export type TrackedWorkspaceEdit = ReturnType<typeof createTrackedWorkspaceEdit>
