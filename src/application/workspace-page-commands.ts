import { workspaceReducer } from '../domain/workspace'
import { changeFolder, inFolder, parentPath } from '../domain/page-folder'
import { createKnowledgeDocument } from '../domain/knowledge-document'
import type { WorkspaceCommands, WorkspaceRuntime } from './workspace-command-contract'
import type { WorkspaceStore } from './workspace-store'

type Commands = Pick<WorkspaceCommands,
  | 'finishPublication'
  | 'addFolder'
  | 'changeFolder'
  | 'movePage'
  | 'addKnowledgeDocument'
  | 'renameKnowledgeDocument'
  | 'changeKnowledgeDocumentContent'
  | 'changeKnowledgeDocumentKind'
  | 'changeKnowledgeDocumentSourceOfTruth'
  | 'changeKnowledgeDocumentProject'
  | 'deleteKnowledgeDocument'
>

export function createPageCommands(
  store: WorkspaceStore,
  runtime: WorkspaceRuntime,
): Commands {
  return {
    finishPublication(expected, path, localCopy, shortcut) {
      if (store.getState() !== expected) {throw new Error('Local data changed. The new shared folder is in Teams.')}
      const original = changeFolder(expected, undefined, path, localCopy)
      const workspace = workspaceReducer(original, { type: 'page/moved', kind: 'team', id: shortcut, folder: parentPath(path) || undefined })
      store.dispatch({ type: 'workspace/editCommitted', workspace })
    },
    addFolder(projectId, path) {
      store.dispatch({ type: 'folder/changed', projectId, to: path })
    },
    changeFolder(projectId, path, destination) {
      store.dispatch({ type: 'folder/changed', projectId, from: path, to: destination })
    },
    movePage(kind, id, folder, projectId) {
      store.dispatch({ type: 'page/moved', kind, id, folder, projectId })
    },

    addKnowledgeDocument(title, input) {
      const document = inFolder(createKnowledgeDocument({
        id: runtime.nextId(),
        title,
        kind: input.kind,
        content: input.content,
        projectId: input.projectId,
        sourceOfTruth: input.sourceOfTruth,
      }), input.folder)

      store.dispatch({ type: 'knowledgeDocument/added', document })
      return document
    },

    renameKnowledgeDocument(documentId, title) {
      store.dispatch({
        type: 'knowledgeDocument/titleChanged',
        documentId,
        title,
      })
    },

    changeKnowledgeDocumentContent(documentId, content) {
      store.dispatch({
        type: 'knowledgeDocument/contentChanged',
        documentId,
        content,
      })
    },

    changeKnowledgeDocumentKind(documentId, kind) {
      store.dispatch({
        type: 'knowledgeDocument/kindChanged',
        documentId,
        kind,
      })
    },

    changeKnowledgeDocumentSourceOfTruth(documentId, sourceOfTruth) {
      store.dispatch({
        type: 'knowledgeDocument/sourceOfTruthChanged',
        documentId,
        sourceOfTruth,
      })
    },

    changeKnowledgeDocumentProject(documentId, projectId) {
      store.dispatch({
        type: 'knowledgeDocument/projectChanged',
        documentId,
        projectId,
      })
    },

    deleteKnowledgeDocument(documentId) {
      store.dispatch({ type: 'knowledgeDocument/deleted', documentId })
    },
  }
}
