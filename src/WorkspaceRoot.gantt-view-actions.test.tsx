/** @vitest-environment jsdom */

import { openTaskActions, openTaskDetails } from './openTaskDetails.test-helper'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { createWorkspaceCommands } from './application/workspace-commands'
import { createWorkspaceStore } from './application/workspace-store'
import {
  createDefaultViewPreferences,
  updateViewPreferences,
} from './domain/view-preferences'
import { MemoryStore } from './MemoryStore.test-helper'
import { WorkspaceRoot } from './WorkspaceRoot'

describe('WorkspaceRoot Gantt view Task details', () => {
  it('keeps Task actions, suppresses List grouping, and restores grouping after switching back', async () => {
    const user = userEvent.setup()
    const store = createWorkspaceStore(new MemoryStore())
    const ids = ['project-1', 'task-beta', 'task-alpha', 'task-low']
    const commands = createWorkspaceCommands(store, {
      nextId: () => ids.shift() ?? 'unexpected-id',
      now: () => '2026-09-12T02:50:00.000Z',
    })
    const project = commands.addProject('Robotics Research')
    const beta = commands.addTask(project.id, 'Beta review')
    const alpha = commands.addTask(project.id, 'Alpha notes')
    const low = commands.addTask(project.id, 'Low-priority cleanup')
    commands.changeTaskPriority(beta.id, 'high')
    commands.changeTaskPriority(low.id, 'low')
    commands.changeTaskStartDate(alpha.id, '2026-09-14')
    commands.changeTaskDueDate(alpha.id, '2026-09-16')

    const initialViewPreferences = updateViewPreferences(
      createDefaultViewPreferences(),
      {
        projectView: project.id,
        sort: 'title',
        group: 'priority',
        viewMode: 'timeline',
      },
    )

    render(
      <WorkspaceRoot
        store={store}
        commands={commands}
        initialViewPreferences={initialViewPreferences}
      />,
    )

    const projectHeading = screen.getByRole('heading', {
      name: 'Robotics Research',
    })
    const projectSection = projectHeading.closest<HTMLElement>('section')
    if (!projectSection) {throw new Error('Expected section')}
    const projectView = within(projectSection)

    expect(
      projectView.getByRole('list', { name: 'Task timeline for Robotics Research' }),
    ).toBeTruthy()
    expect(projectView.getAllByRole('button', { name: /Open details for/ })).toHaveLength(3)
    expect(projectView.queryByRole('heading', { name: 'High' })).toBeNull()
    expect(projectView.queryByRole('heading', { name: 'Normal' })).toBeNull()
    expect(projectView.queryByRole('heading', { name: 'Low' })).toBeNull()
    openTaskDetails('Alpha notes')
    openTaskActions('Alpha notes')
    expect(
      screen.getByRole('button', { name: 'Duplicate task Alpha notes' }),
    ).toBeTruthy()

    await user.selectOptions(screen.getByLabelText('Task view'), 'list')

    expect(
      projectView.queryByRole('list', { name: 'Task timeline for Robotics Research' }),
    ).toBeNull()
    expect(projectView.getByRole('heading', { name: 'High' })).toBeTruthy()
    expect(projectView.getByRole('heading', { name: 'Normal' })).toBeTruthy()
    expect(projectView.getByRole('heading', { name: 'Low' })).toBeTruthy()
    expect(ids).toEqual([])
  })
})
