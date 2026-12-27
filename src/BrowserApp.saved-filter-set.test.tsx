/** @vitest-environment jsdom */

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { createProject } from './domain/project'
import { createTask } from './domain/task'
import { getTaskFilterSets } from './domain/view-preferences'
import {
  loadViewPreferences,
} from './persistence/view-preferences-storage'
import { loadWorkspace, saveWorkspace } from './persistence/workspace-storage'

import { MemoryStore } from './MemoryStore.test-helper'

import { BrowserApp } from './BrowserApp'

describe('BrowserApp saved Task filter sets', () => {
  it('saves the current filters in view preferences without changing workspace data', async () => {
    const user = userEvent.setup()
    const storage = new MemoryStore()
    const project = createProject({
      id: 'project-1',
      name: 'Robotics Research',
      now: '2026-09-05T03:10:00.000Z',
    })
    const task = createTask({
      id: 'task-1',
      projectId: project.id,
      title: 'Calibrate camera',
      now: '2026-09-05T03:11:00.000Z',
    })
    const workspace = { projects: [project], tasks: [task] }

    saveWorkspace(storage, workspace)

    render(
      <BrowserApp
        storage={storage}
        runtime={{
          nextId: () => 'unused-id',
          now: () => '2026-09-05T03:12:00.000Z',
        }}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Show task filters' }))
    await user.type(screen.getByLabelText('Search tasks'), 'camera')
    await user.selectOptions(screen.getByLabelText('Filter by status'), 'doing')
    await user.selectOptions(screen.getByLabelText('Filter by priority'), 'high')
    await user.selectOptions(
      screen.getByLabelText('Filter by due date'),
      'withDueDate',
    )
    await user.selectOptions(screen.getByLabelText('Sort tasks'), 'title')
    await user.selectOptions(screen.getByLabelText('Group tasks'), 'status')
    await user.type(screen.getByLabelText('Filter set name'), 'Lab review')
    await user.click(
      screen.getByRole('button', { name: 'Save current filters' }),
    )

    const preferences = loadViewPreferences(storage)
    expect(getTaskFilterSets(preferences)).toEqual([
      {
        name: 'Lab review',
        query: 'camera',
        status: 'doing',
        priority: 'high',
        dueDate: 'withDueDate',
      },
    ])
    expect(preferences.sort).toBe('title')
    expect(preferences.group).toBe('status')
    expect(loadWorkspace(storage)).toEqual(workspace)
  })
})
