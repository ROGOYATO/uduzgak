import { expect, it } from 'vitest'
import { MemoryStore } from '../MemoryStore.test-helper'
import { createWorkspaceCommands } from './workspace-commands'
import { createWorkspaceStore } from './workspace-store'

it('keeps notes and lists in the same nested folder across reloads and rejects invalid moves', () => {
  const storage = new MemoryStore()
  const store = createWorkspaceStore(storage)
  let id = 0
  const commands = createWorkspaceCommands(store, {
    nextId: () => String(++id), now: () => '2026-12-28T17:00:00.000Z',
  })
  const project = commands.addProject('Product')
  const list = commands.addTaskList(project.id, 'Launch')
  const note = commands.addKnowledgeDocument('Brief', { kind: 'note', content: 'Kickoff', projectId: project.id })
  commands.movePage('list', list.id, 'Work/Design')
  commands.movePage('page', note.id, 'Work/Design')
  for (const path of ['Work//Design', '../outside', 'a/b/c/d/e/f/g']) {
    expect(() => commands.movePage('page', note.id, path)).toThrow()
  }
  const reloaded = createWorkspaceStore(storage).getState()
  expect(reloaded.lists?.[0].folder).toBe('Work/Design')
  expect(reloaded.knowledgeDocuments?.[0]).toMatchObject({ content: 'Kickoff', folder: 'Work/Design' })
  commands.movePage('page', note.id)
  expect(store.getState().knowledgeDocuments?.[0].folder).toBeUndefined()
})
