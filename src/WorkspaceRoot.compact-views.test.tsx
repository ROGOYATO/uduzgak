/** @vitest-environment jsdom */

import { openTaskActions, openTaskDetails } from './openTaskDetails.test-helper'
import { fireEvent, render, screen, within } from '@testing-library/react'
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

describe('WorkspaceRoot compact task views', () => {
  it.each(['table', 'timeline'] as const)('%s shows one entry per task and edits the selected task in the details panel', async (viewMode) => {
    const user = userEvent.setup()
    const store = createWorkspaceStore(new MemoryStore())
    const ids = ['project-1', 'task-beta', 'task-alpha', 'task-low']
    const commands = createWorkspaceCommands(store, {
      nextId: () => ids.shift() ?? 'unexpected-id',
      now: () => '2026-09-05T23:30:00.000Z',
    })
    const project = commands.addProject('Robotics Research')
    const beta = commands.addTask(project.id, 'Beta review')
    const alpha = commands.addTask(project.id, 'Alpha notes')
    const low = commands.addTask(project.id, 'Low-priority cleanup')
    commands.changeTaskPriority(beta.id, 'high')
    commands.changeTaskPriority(low.id, 'low')
    commands.changeTaskDueDate(beta.id, '2026-09-12')
    commands.changeTaskDueDate(alpha.id, '2026-09-08')

    const initialViewPreferences = updateViewPreferences(
      createDefaultViewPreferences(),
      {
        projectView: project.id,
        sort: 'title',
        group: 'priority',
        viewMode,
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

    const role = viewMode === 'table' ? 'table' : 'list'
    const name = `Task ${viewMode} for Robotics Research`
    const compactView = within(projectView.getByRole(role, { name }))
    expect(compactView.getAllByRole('button', { name: /^Open details for/ }).map(button => button.textContent)).toEqual([
      'Alpha notes', 'Beta review', 'Low-priority cleanup',
    ])
    expect(compactView.getAllByRole('button', { name: /^Change due date for/ })).toHaveLength(viewMode === 'table' ? 3 : 1)
    if (viewMode === 'table') {
      expect(compactView.getAllByRole('button', { name: /^Change priority for/ })).toHaveLength(3)
      expect(compactView.getAllByRole('button', { name: /^Change status for/ })).toHaveLength(3)
    }
    expect(projectView.getAllByRole('button', { name: /^Open details for/ })).toHaveLength(3)
    expect(projectView.queryByRole('heading', { name: 'High' })).toBeNull()
    expect(screen.queryByLabelText('Status for Alpha notes')).toBeNull()
    await user.click(compactView.getByLabelText('Select task Alpha notes'))
    expect(screen.getByText('1 task selected')).toBeTruthy()

    openTaskDetails('Alpha notes')
    const detail = within(screen.getByRole('complementary', { name: 'Task details' }))
    await user.selectOptions(detail.getByLabelText('Status for Alpha notes'), 'doing')
    expect(store.getState().tasks.find(task => task.id === alpha.id)?.status).toBe('doing')
    fireEvent.change(detail.getByLabelText('Due date for Alpha notes'), { target: { value: '2026-09-15' } })
    if (viewMode === 'table') {
      const row = compactView.getByRole('row', { name: /Alpha notes/ })
      expect(row.textContent).toContain('Doing')
      expect(row.textContent).toContain('2026-09-15')
    } else {
      expect(compactView.getAllByRole('listitem').map(item => item.getAttribute('aria-label'))).toEqual([
        '2026-09-12 timeline item Beta review', '2026-09-15 timeline item Alpha notes',
        'No due date timeline item Low-priority cleanup',
      ])
    }
    openTaskActions('Alpha notes')
    expect(detail.getByRole('button', { name: 'Duplicate task Alpha notes' })).toBeTruthy()
    await user.click(detail.getByRole('button', { name: 'Close task details' }))
    expect(document.activeElement).toBe(compactView.getByRole('button', { name: 'Open details for Alpha notes' }))
    expect(screen.queryByRole('complementary', { name: 'Task details' })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Exit bulk selection mode' }))
    await user.selectOptions(screen.getByLabelText('Task view'), 'list')
    expect(projectView.queryByRole(role, { name })).toBeNull()
    for (const priority of ['High', 'Normal', 'Low']) {
      expect(projectView.getByRole('heading', { name: priority })).toBeTruthy()
    }
    expect(projectView.getByLabelText('Status for Alpha notes')).toHaveProperty('value', 'doing')
    await user.selectOptions(screen.getByLabelText('Task view'), viewMode)
    openTaskDetails('Alpha notes')
    openTaskActions('Alpha notes')
    await user.click(screen.getByRole('button', { name: 'Archive task Alpha notes' }))
    expect(screen.queryByRole('complementary', { name: 'Task details' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Open details for Alpha notes' })).toBeNull()
    const nextTitle = viewMode === 'table' ? 'Beta review' : 'Low-priority cleanup'
    expect(document.activeElement).toBe(screen.getByRole('button', { name: `Open details for ${nextTitle}` }))
    expect(ids).toEqual([])
  })
})
