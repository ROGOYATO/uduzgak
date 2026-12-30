import { expect, it } from 'vitest'
import { MemoryStore } from './MemoryStore.test-helper'
import { createWorkspaceCommands } from './application/workspace-commands'
import { createWorkspaceStore } from './application/workspace-store'
import { planPublication } from './folder-publication'

function setup() {
  const storage = new MemoryStore()
  const store = createWorkspaceStore(storage)
  let id = 0
  const commands = createWorkspaceCommands(store, {
    nextId: () => String(++id), now: () => '2026-12-30T10:00:00.000Z',
  })
  commands.addFolder(undefined, 'Private')
  commands.addFolder(undefined, 'Private/Lab')
  return { storage, store, commands }
}

it('sends only the selected subtree and retains the original metadata and shortcuts locally', () => {
  const { commands, storage, store } = setup()
  commands.addFolder(undefined, 'Private/Lab (local)')
  commands.addFolder(undefined, 'Private/Lab/Parts')
  commands.addKnowledgeDocument('Brief', { kind: 'note', folder: 'Private/Lab', content: 'Notes' })
  commands.addKnowledgeDocument('Secret', { kind: 'doc', folder: 'Private/Lab-2', content: 'Personal' })
  const project = commands.addProject('Build', 'Private/Lab/Parts')
  commands.changeTaskStatus(commands.addTask(project.id, 'Inspect').id, 'done')
  commands.archiveTask(commands.addTask(project.id, 'Old').id)
  commands.movePage('file', 'data', 'Private/Lab')
  commands.movePage('team', 'ada:existing', 'Private/Lab/Parts')
  const state = store.getState()
  expect(() => planPublication(state, 'Private/Lab', [])).toThrow(/file/i)
  const plan = planPublication(state, 'Private/Lab', [{ id: 'data', name: 'pcb.txt', size: 3, type: 'text/plain', added: 1 }])
  expect(plan.folders).toEqual([
    { name: 'Lab', parent: null, items: [{ kind: 'note', name: 'Brief', content: 'Notes' }, { kind: 'file', name: 'pcb.txt', size: 3 }] },
    { name: 'Parts', parent: 0, items: [{ kind: 'list', name: 'Build', tasks: [{ title: 'Inspect', done: true }] }] },
  ])
  expect(plan.localCopy).toBe('Private/Lab (local 2)')
  commands.finishPublication(state, 'Private/Lab', plan.localCopy, 'ada:new')
  const saved = createWorkspaceStore(storage).getState()
  expect(saved.teamPlaces).toEqual([{ id: 'ada:existing', folder: 'Private/Lab (local 2)/Parts' }, { id: 'ada:new', folder: 'Private' }])
  expect(saved.filePlaces?.[0].folder).toBe(plan.localCopy)
  expect(saved.tasks).toHaveLength(2)
  expect(saved.knowledgeDocuments?.[1].folder).toBe('Private/Lab-2')
})

it('converts empty folders in place and refuses to replace changed local data', () => {
  const { store, commands } = setup()
  const state = store.getState()
  expect(planPublication(state, 'Private/Lab', []).localCopy).toBeUndefined()
  expect(() => planPublication(state, '', [])).toThrow()
  commands.addFolder(undefined, 'Other')
  expect(() => commands.finishPublication(state, 'Private/Lab', undefined, 'ada:new')).toThrow()
  expect(store.getState().teamPlaces).toBeUndefined()
  commands.finishPublication(store.getState(), 'Private/Lab', undefined, 'ada:new')
  expect(store.getState().folders?.map(folder => folder.path)).toEqual(['Private', 'Other'])
  expect(store.getState().teamPlaces).toEqual([{ id: 'ada:new', folder: 'Private' }])
})

it('checks duplicate titles before transferring files and orders bytes by folder', () => {
  const { commands, store } = setup()
  commands.addFolder(undefined, 'Private/Lab/Child')
  commands.movePage('file', 'one', 'Private/Lab/Child')
  commands.movePage('file', 'two', 'Private/Lab')
  const files = ['one', 'two'].map(id => ({ id, name: id, size: 5, type: 'text/plain', added: 1 }))
  expect(planPublication(store.getState(), 'Private/Lab', files).ordered.map(item => item.id)).toEqual(['two', 'one'])
  commands.addKnowledgeDocument('Brief', { kind: 'doc', content: 'One', folder: 'Private/Lab' })
  commands.addKnowledgeDocument('Brief', { kind: 'doc', content: 'Two', folder: 'Private/Lab' })
  expect(() => planPublication(store.getState(), 'Private/Lab', files)).toThrow(/duplicate/)
})
