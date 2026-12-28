/** @vitest-environment jsdom */

import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { createWorkspaceCommands } from './application/workspace-commands'
import { createWorkspaceStore } from './application/workspace-store'
import {
  createDefaultViewPreferences,
  updateViewPreferences,
} from './domain/view-preferences'
import { MemoryStore } from './MemoryStore.test-helper'
import { WorkspaceRoot } from './WorkspaceRoot'

describe('WorkspaceRoot List columns', () => {
  it('renders fixed Task columns in the selected sort order', () => {
    const store = createWorkspaceStore(new MemoryStore())
    const ids = [
      'project-1',
      'list-lab',
      'task-beta',
      'task-alpha',
      'task-done',
    ]
    const commands = createWorkspaceCommands(store, {
      nextId: () => ids.shift() ?? 'unexpected-id',
      now: () => '2026-09-05T23:20:00.000Z',
    })
    const project = commands.addProject('Robotics Research')
    const list = commands.addTaskList(project.id, 'Lab')
    const beta = commands.addTask(project.id, 'Beta review', list.id)
    commands.addTask(project.id, 'Alpha notes')
    const done = commands.addTask(project.id, 'Publish results', list.id)
    commands.changeTaskStatus(beta.id, 'doing')
    commands.changeTaskPriority(beta.id, 'high')
    commands.changeTaskDueDate(beta.id, '2026-09-12')
    commands.changeTaskStatus(done.id, 'done')
    commands.changeTaskPriority(done.id, 'low')
    commands.changeTaskDueDate(done.id, '2026-09-10')

    const initialViewPreferences = updateViewPreferences(
      createDefaultViewPreferences(),
      {
        projectView: project.id,
        sort: 'title',
        viewMode: 'list',
      },
    )

    render(
      <WorkspaceRoot
        store={store}
        commands={commands}
        initialViewPreferences={initialViewPreferences}
      />,
    )

    const listView = screen.getByRole('list', { name: 'Task list for Robotics Research' })
    const rows = within(listView).getAllByRole('listitem')
    expect(rows.map(row => within(row).getByRole('button', { name: /^Open details for/ }).textContent))
      .toEqual(['Alpha notes', 'Beta review', 'Publish results'])
    expect(within(rows[0]).getByText('No list')).toBeTruthy()
    expect(within(rows[1]).getByText('Lab')).toBeTruthy()
    expect(within(rows[2]).getByText('Lab')).toBeTruthy()
    expect(rows.map(row => within(row).getByLabelText<HTMLSelectElement>(/^Status for /).value)).toEqual(['todo', 'doing', 'done'])
    expect(rows.map(row => within(row).getByLabelText<HTMLSelectElement>(/^Priority for /).value)).toEqual(['normal', 'high', 'low'])
    expect(rows.map(row => within(row).getByLabelText<HTMLInputElement>(/^Due date for /).value)).toEqual(['', '2026-09-12', '2026-09-10'])
    expect(ids).toEqual([])
  })
})
