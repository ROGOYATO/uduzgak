import { describe, expect, it } from 'vitest'

import { MemoryStore } from '../MemoryStore.test-helper'
import { createProject } from '../domain/project'
import { createTask } from '../domain/task'
import { loadWorkspace, saveWorkspace } from '../persistence/workspace-storage'

import type { KeyValueStore } from '../persistence/workspace-storage'

import { createWorkspaceStore } from './workspace-store'

const project = createProject({
  id: 'project-1',
  name: 'Robotics Research',
  now: '2026-09-03T00:00:00.000Z',
})

const task = createTask({
  id: 'task-1',
  projectId: project.id,
  title: 'Draft experiment plan',
  now: '2026-09-03T00:05:00.000Z',
})

describe('workspace store', () => {
  it('loads previously saved workspace state', () => {
    const storage = new MemoryStore()
    const saved = { projects: [project], tasks: [task] }
    saveWorkspace(storage, saved)

    const store = createWorkspaceStore(storage)

    expect(store.getState()).toEqual(saved)
  })

  it('persists accepted reducer actions', () => {
    const storage = new MemoryStore()
    const store = createWorkspaceStore(storage)

    store.dispatch({
      type: 'project/added',
      project,
    })

    expect(store.getState().projects).toEqual([project])
    expect(loadWorkspace(storage).projects).toEqual([project])
  })
})


describe('workspace store subscriptions', () => {
  it('notifies subscribers after an accepted action', () => {
    const storage = new MemoryStore()
    const store = createWorkspaceStore(storage)
    const observedProjectCounts: Array<number> = []

    store.subscribe(() => {
      observedProjectCounts.push(store.getState().projects.length)
    })

    store.dispatch({
      type: 'project/added',
      project,
    })

    expect(observedProjectCounts).toEqual([1])
  })

  it('stops notifying a subscriber after unsubscribe', () => {
    const storage = new MemoryStore()
    const store = createWorkspaceStore(storage)
    let calls = 0

    const unsubscribe = store.subscribe(() => {
      calls += 1
    })

    unsubscribe()

    store.dispatch({
      type: 'project/added',
      project,
    })

    expect(calls).toBe(0)
  })
})


class FailingWriteStore implements KeyValueStore {
  getItem() {
    return null
  }

  setItem() {
    throw new Error('Persistence write failed')
  }
}

it('keeps state and subscribers unchanged when persistence fails', () => {
  const store = createWorkspaceStore(new FailingWriteStore())
  const observedProjectCounts: Array<number> = []

  store.subscribe(() => {
    observedProjectCounts.push(store.getState().projects.length)
  })

  expect(() =>
    store.dispatch({
      type: 'project/added',
      project,
    }),
  ).toThrow('Persistence write failed')

  expect(store.getState().projects).toEqual([])
  expect(observedProjectCounts).toEqual([])
})

it('reports a full workspace without publishing the rejected edit and accepts a retry', () => {
  const storage = new MemoryStore()
  saveWorkspace(storage, { projects: [project], tasks: [] })
  let full = true
  const store = createWorkspaceStore({
    getItem: key => storage.getItem(key),
    setItem(key, value) {
      if (full) {throw new DOMException('Browser storage limit', 'QuotaExceededError')}
      storage.setItem(key, value)
    },
  })
  const updates: Array<number> = []
  store.subscribe(() => updates.push(store.getState().tasks.length))
  const add = () => store.dispatch({ type: 'task/added', task })
  expect(add).toThrow('Workspace not saved. Browser storage is full.')
  expect(loadWorkspace(storage).projects).toEqual([project])
  expect(store.getState().tasks).toEqual([])
  expect(updates).toEqual([])
  full = false
  add()
  expect(loadWorkspace(storage).tasks).toEqual([task])
  expect(updates).toEqual([1])
})
