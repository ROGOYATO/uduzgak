/** @vitest-environment jsdom */

import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { createWorkspaceCommands } from './application/workspace-commands'
import { createWorkspaceStore } from './application/workspace-store'
import {
  createDefaultViewPreferences,
  updateViewPreferences,
} from './domain/view-preferences'
import { MemoryStore } from './MemoryStore.test-helper'
import { WorkspaceRoot } from './WorkspaceRoot'

class MemoryDataTransfer {
  private readonly values = new Map<string, string>()

  setData(type: string, value: string) {
    this.values.set(type, value)
  }

  getData(type: string) {
    return this.values.get(type) ?? ''
  }
}

describe('WorkspaceRoot Gantt drag scheduling', () => {
  it('moves a bar along the shared date scale while preserving duration', () => {
    const store = createWorkspaceStore(new MemoryStore())
    const ids = ['project-1', 'task-1', 'task-2']
    const commands = createWorkspaceCommands(store, {
      nextId: () => ids.shift() ?? 'unexpected-id',
      now: () => '2026-10-06T00:40:00.000Z',
    })
    const project = commands.addProject('Launch')
    const task = commands.addTask(project.id, 'Prepare release')
    commands.changeTaskStartDate(task.id, '2026-10-10')
    commands.changeTaskDueDate(task.id, '2026-10-12')

    const anchor = commands.addTask(project.id, 'Final review')
    commands.changeTaskGanttSchedule(anchor.id, '2026-10-20', '2026-10-29')

    const initialViewPreferences = updateViewPreferences(
      createDefaultViewPreferences(),
      { projectView: project.id, viewMode: 'timeline' },
    )

    render(
      <WorkspaceRoot
        store={store}
        commands={commands}
        initialViewPreferences={initialViewPreferences}
      />,
    )

    const bar = screen.getByLabelText('Schedule bar for Prepare release')
    const track = screen.getByLabelText('Move schedule for Prepare release')
    track.getBoundingClientRect = () => new DOMRect(0, 0, 200, 28)
    bar.getBoundingClientRect = () => new DOMRect(0, 0, 30, 20)
    const dataTransfer = new MemoryDataTransfer()
    const drag = new MouseEvent('dragstart', { bubbles: true, clientX: 15 })
    Object.defineProperty(drag, 'dataTransfer', { value: dataTransfer })
    fireEvent(bar, drag)
    const drop = new MouseEvent('drop', { bubbles: true, clientX: 110 })
    Object.defineProperty(drop, 'dataTransfer', { value: dataTransfer })
    fireEvent(track, drop)

    expect(store.getState().tasks[0]).toMatchObject({
      startDate: '2026-10-20',
      dueDate: '2026-10-22',
    })
    expect(ids).toEqual([])
  })
})
