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

it('moves a folder atomically and promotes children on removal without crossing projects', () => {
  const storage = new MemoryStore()
  const store = createWorkspaceStore(storage)
  let id = 0
  const commands = createWorkspaceCommands(store, {
    nextId: () => String(++id), now: () => '2026-12-30T10:00:00.000Z',
  })
  const project = commands.addProject('Product')
  commands.addFolder(undefined, 'Plans')
  commands.addFolder(project.id, 'Plans')
  commands.addFolder(project.id, 'Plans/Q1')
  commands.addFolder(project.id, 'Archive')
  expect(createWorkspaceStore(storage).getState().folders).toHaveLength(4)
  const list = commands.addTaskList(project.id, 'Launch', 'Plans/Q1')
  const task = commands.addTask(project.id, 'Review')
  commands.changeTaskList(task.id, list.id)
  commands.addKnowledgeDocument('Brief', { kind: 'doc', content: 'Keep', projectId: project.id, folder: 'Plans' })
  expect(() => commands.changeFolder(project.id, 'Plans', 'Plans/Q1/Down')).toThrow()
  expect(() => commands.changeFolder(project.id, 'Plans', 'Archive')).toThrow()
  commands.changeFolder(project.id, 'Plans', 'Archive/History')
  expect(store.getState().lists?.[0].folder).toBe('Archive/History/Q1')
  commands.changeFolder(project.id, 'Archive/History')
  const moved = createWorkspaceStore(storage).getState()
  expect(moved.folders).toContainEqual({ path: 'Plans' })
  expect(moved.knowledgeDocuments?.[0]).toMatchObject({ content: 'Keep', folder: 'Archive' })
  expect(moved.lists?.[0].folder).toBe('Archive/Q1')
  commands.deleteTaskList(list.id)
  expect(store.getState().tasks[0]).toMatchObject({ id: task.id, projectId: project.id })
  expect(store.getState().tasks[0].listId).toBeUndefined()
})
