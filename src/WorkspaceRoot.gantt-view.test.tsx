/** @vitest-environment jsdom */

import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { createWorkspaceCommands } from './application/workspace-commands'
import { createWorkspaceStore } from './application/workspace-store'
import {
  createDefaultViewPreferences,
  updateViewPreferences,
} from './domain/view-preferences'
import { MemoryStore } from './MemoryStore.test-helper'
import { WorkspaceRoot } from './WorkspaceRoot'

function renderCriticalGanttWorkspace({ conflicting = false } = {}) {
  const store = createWorkspaceStore(new MemoryStore())
  const ids = ['project-1', 'task-a', 'task-b', 'task-c', 'task-u', 'edge-1', 'edge-2']
  const commands = createWorkspaceCommands(store, {
    nextId: () => ids.shift() ?? 'unexpected-id',
    now: () => '2026-10-17T01:00:00.000Z',
  })
  const project = commands.addProject('Demo')
  const alpha = commands.addTask(project.id, 'Alpha')
  const beta = commands.addTask(project.id, 'Beta')
  const side = commands.addTask(project.id, 'Side task')
  commands.addTask(project.id, 'Unscheduled')
  commands.changeTaskStartDate(alpha.id, '2026-10-19')
  commands.changeTaskDueDate(alpha.id, '2026-10-20')
  commands.changeTaskStartDate(beta.id, conflicting ? '2026-10-20' : '2026-10-21')
  commands.changeTaskDueDate(beta.id, '2026-10-23')
  commands.changeTaskStartDate(side.id, '2026-10-21')
  commands.changeTaskDueDate(side.id, '2026-10-21')
  commands.addTaskRelationship('blocks', alpha.id, beta.id)
  commands.addTaskRelationship('blocks', alpha.id, side.id)
  const initialViewPreferences = updateViewPreferences(
    createDefaultViewPreferences(),
    { projectView: project.id, viewMode: 'timeline' },
  )
  render(<WorkspaceRoot store={store} commands={commands} initialViewPreferences={initialViewPreferences} />)
  return { store, commands, alpha, beta, side, ids }
}

const overview = () => screen.getByRole('list', { name: 'Task timeline for Demo' })
const dependencies = () => screen.getByRole('list', { name: 'Gantt dependencies for Demo' })

describe('WorkspaceRoot Gantt view', () => {
  it('renders every incoming Task row and marks only complete date ranges scheduled', () => {
    const store = createWorkspaceStore(new MemoryStore())
    const ids = ['project-1', 'task-a', 'task-b', 'task-c', 'task-d']
    const commands = createWorkspaceCommands(store, {
      nextId: () => ids.shift() ?? 'unexpected-id',
      now: () => '2026-09-12T02:40:00.000Z',
    })
    const project = commands.addProject('Robotics Research')
    const alpha = commands.addTask(project.id, 'Alpha scheduled')
    const beta = commands.addTask(project.id, 'Beta missing start')
    const gamma = commands.addTask(project.id, 'Gamma missing due')
    commands.addTask(project.id, 'Delta unscheduled')
    commands.changeTaskStartDate(alpha.id, '2026-09-14')
    commands.changeTaskDueDate(alpha.id, '2026-09-16')
    commands.changeTaskDueDate(beta.id, '2026-09-17')
    commands.changeTaskStartDate(gamma.id, '2026-09-18')

    const initialViewPreferences = updateViewPreferences(
      createDefaultViewPreferences(),
      {
        projectView: project.id,
        sort: 'title',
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

    const gantt = screen.getByRole('list', {
      name: 'Task timeline for Robotics Research',
    })
    expect(
      within(gantt)
        .getAllByRole('listitem')
        .map((item) => item.getAttribute('aria-label')),
    ).toEqual([
      '2026-09-14 to 2026-09-16 timeline item Alpha scheduled',
      '2026-09-17 timeline item Beta missing start',
      'No due date timeline item Delta unscheduled',
      'Starts 2026-09-18 timeline item Gamma missing due',
    ])
    expect(within(gantt).getByLabelText('Schedule bar for Alpha scheduled').draggable).toBe(true)
    expect(within(gantt).getByLabelText('Schedule bar for Beta missing start').draggable).toBe(false)
    expect(within(gantt).getByLabelText('Schedule bar for Gamma missing due').draggable).toBe(false)
    expect(within(gantt).getByRole('button', { name: 'Change due date for Delta unscheduled, No due date' })).toBeTruthy()
    expect(within(gantt).getAllByText('Unscheduled')).toHaveLength(3)
    expect(ids).toEqual([])
  })

  it('filters only the Gantt overview to critical Tasks, preserving detail controls and stored data', () => {
    const { store, ids } = renderCriticalGanttWorkspace()
    const snapshot = JSON.stringify(store.getState())
    const toggle = screen.getByRole('button', { name: 'Critical tasks only in Gantt overview' })

    expect(within(overview()).getAllByRole('listitem')).toHaveLength(4)
    expect(within(dependencies()).getAllByRole('listitem')).toHaveLength(2)
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-pressed')).toBe('true')
    expect(within(overview()).getAllByRole('listitem')).toHaveLength(2)
    expect(within(overview()).getByText('Alpha')).toBeTruthy()
    expect(within(overview()).getByText('Beta')).toBeTruthy()
    expect(within(overview()).queryByText('Side task')).toBeNull()
    expect(within(overview()).queryByText('Unscheduled')).toBeNull()
    expect(within(dependencies()).getAllByRole('listitem')).toHaveLength(1)
    expect(within(dependencies()).getByText('Alpha blocks Beta')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Open details for Side task' })).toBeTruthy()
    expect(screen.getByText(/Logical critical path: 5 days/)).toBeTruthy()
    fireEvent.click(toggle)
    expect(within(overview()).getAllByRole('listitem')).toHaveLength(4)
    expect(within(dependencies()).getAllByRole('listitem')).toHaveLength(2)
    expect(JSON.stringify(store.getState())).toBe(snapshot)
    expect(ids).toEqual([])
  })

  it('reveals early and late Gantt logical offsets on request without editing schedules', () => {
    const { store } = renderCriticalGanttWorkspace()
    const before = JSON.stringify(store.getState())
    const toggle = screen.getByRole('button', { name: 'Show Gantt logical offsets' })
    expect(screen.queryByLabelText('Gantt logical offsets for Alpha')).toBeNull()
    fireEvent.click(toggle)
    expect(screen.getByLabelText('Gantt logical offsets for Alpha').textContent).toContain('Earliest 0 to 2 days; latest 0 to 2 days')
    expect(screen.getByLabelText('Gantt logical offsets for Side task').textContent).toContain('Earliest 2 to 3 days; latest 4 to 5 days')
    expect(screen.queryByLabelText('Gantt logical offsets for Unscheduled')).toBeNull()
    fireEvent.click(toggle)
    expect(screen.queryByLabelText('Gantt logical offsets for Alpha')).toBeNull()
    expect(JSON.stringify(store.getState())).toBe(before)
  })

  it('selects visible critical Tasks for existing bulk controls without changing Workspace state', () => {
    const { store } = renderCriticalGanttWorkspace()
    const before = JSON.stringify(store.getState())
    fireEvent.click(screen.getByRole('button', { name: 'Select visible critical Gantt tasks' }))
    expect(screen.getByText('2 tasks selected')).toBeTruthy()
    expect((screen.getByLabelText<HTMLInputElement>('Select task Alpha')).checked).toBe(true)
    expect((screen.getByLabelText<HTMLInputElement>('Select task Beta')).checked).toBe(true)
    expect((screen.getByLabelText<HTMLInputElement>('Select task Side task')).checked).toBe(false)
    expect((screen.getByLabelText<HTMLInputElement>('Select task Unscheduled')).checked).toBe(false)
    expect(JSON.stringify(store.getState())).toBe(before)
  })

  it('warns about a real Gantt blocking date conflict and clears it after schedule correction', async () => {
    const { store, commands, beta } = renderCriticalGanttWorkspace({ conflicting: true })
    const warning = screen.getByRole('list', { name: 'Gantt schedule conflicts for Demo' })
    expect(within(warning).getByText('Alpha ends 2026-10-20; Beta starts 2026-10-20')).toBeTruthy()
    expect(screen.getByText('1 Gantt dependency schedule conflict')).toBeTruthy()
    await act(async () => { commands.changeTaskStartDate(beta.id, '2026-10-21') })
    expect(screen.queryByRole('list', { name: 'Gantt schedule conflicts for Demo' })).toBeNull()
    expect(store.getState().tasks.find((task) => task.id === beta.id)?.startDate).toBe('2026-10-21')
  })
})


it('shows a separate working-day Gantt analysis without altering calendar-day metrics or Task data', async () => {
  const { commands, beta, store } = renderCriticalGanttWorkspace()
  await act(async () => { commands.changeTaskDueDate(beta.id, '2026-10-25') })
  const before = JSON.stringify(store.getState())
  expect(screen.getByText(/Logical critical path: 7 days/)).toBeTruthy()
  const toggle = screen.getByRole('button', { name: 'Show Gantt working-day analysis' })
  expect(screen.queryByLabelText('Gantt working-day critical path for Demo')).toBeNull()
  fireEvent.click(toggle)
  expect(toggle.getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByLabelText('Gantt working-day critical path for Demo').textContent).toContain('5 working days')
  expect(screen.getByLabelText('Gantt working-day status for Beta').textContent).toContain('Critical (0 working days slack)')
  expect(screen.getByLabelText('Gantt working-day status for Side task').textContent).toContain('Not critical (2 working days slack)')
  expect(screen.queryByLabelText('Gantt working-day status for Unscheduled')).toBeNull()
  fireEvent.click(toggle)
  expect(screen.queryByLabelText('Gantt working-day critical path for Demo')).toBeNull()
  expect(screen.getByText(/Logical critical path: 7 days/)).toBeTruthy()
  expect(JSON.stringify(store.getState())).toBe(before)
})


function addGanttNonWorkingDate(date: string) {
  fireEvent.change(screen.getByLabelText('Gantt non-working date'), { target: { value: date } })
  fireEvent.click(screen.getByText('Add Gantt non-working date', { selector: 'button' }))
}

it('adds and removes a working-calendar exception without mutating Workspace data', () => {
  const { store } = renderCriticalGanttWorkspace()
  const before = JSON.stringify(store.getState())
  fireEvent.click(screen.getByRole('button', { name: 'Show Gantt working-day analysis' }))
  const summary = screen.getByLabelText('Gantt working-day critical path for Demo')
  expect(summary.textContent).toContain('5 working days')
  expect(screen.getByText('Add Gantt non-working date', { selector: 'button' })).toBeTruthy()
  addGanttNonWorkingDate('2026-10-22')
  expect(summary.textContent).toContain('4 working days')
  expect(summary.textContent).toContain('1 excluded date')
  expect((screen.getByLabelText<HTMLInputElement>('Gantt non-working date')).value).toBe('')
  fireEvent.click(screen.getByText('Remove Gantt non-working date 2026-10-22', { selector: 'button' }))
  expect(summary.textContent).toContain('5 working days')
  expect(summary.textContent).toContain('holidays not configured')
  expect(screen.queryByText('Remove Gantt non-working date 2026-10-22', { selector: 'button' })).toBeNull()
  expect(JSON.stringify(store.getState())).toBe(before)
})


it('filters and bulk-selects working-day critical tasks, preserving overview edges', () => {
  const { store } = renderCriticalGanttWorkspace()
  const before = JSON.stringify(store.getState())
  fireEvent.click(screen.getByRole('button', { name: 'Show Gantt working-day analysis' }))
  addGanttNonWorkingDate('2026-10-22')
  addGanttNonWorkingDate('2026-10-23')
  const calendarToggle = screen.getByRole('button', { name: 'Critical tasks only in Gantt overview' })
  fireEvent.click(calendarToggle)
  expect(within(overview()).getAllByRole('listitem')).toHaveLength(2)
  const workingToggle = screen.getByText('Working-day critical tasks only in Gantt overview', { selector: 'button' })
  fireEvent.click(workingToggle)
  expect(calendarToggle.getAttribute('aria-pressed')).toBe('false')
  expect(workingToggle.getAttribute('aria-pressed')).toBe('true')
  expect(within(overview()).getAllByRole('listitem')).toHaveLength(3)
  expect(within(overview()).getByText('Side task')).toBeTruthy()
  expect(within(overview()).queryByText('Unscheduled')).toBeNull()
  expect(within(dependencies()).getAllByRole('listitem')).toHaveLength(2)
  fireEvent.click(workingToggle)
  expect(within(overview()).getAllByRole('listitem')).toHaveLength(4)
  fireEvent.click(screen.getByText('Select visible working-day critical Gantt tasks', { selector: 'button' }))
  expect(screen.getByText('3 tasks selected')).toBeTruthy()
  for (const title of ['Alpha', 'Beta', 'Side task']) {
    expect((screen.getByLabelText<HTMLInputElement>(`Select task ${title}`)).checked).toBe(true)
  }
  expect((screen.getByLabelText<HTMLInputElement>('Select task Unscheduled')).checked).toBe(false)
  expect(JSON.stringify(store.getState())).toBe(before)
})


it('switches Gantt to a Sunday-Thursday workweek without mutating saved Tasks', () => {
  const { store } = renderCriticalGanttWorkspace()
  const before = JSON.stringify(store.getState())
  fireEvent.click(screen.getByRole('button', { name: 'Show Gantt working-day analysis' }))
  const summary = screen.getByLabelText('Gantt working-day critical path for Demo')
  expect(summary.textContent).toContain('5 working days')
  const toggle = screen.getByText('Use Sunday-Thursday Gantt workweek', { selector: 'button' })
  expect(toggle.getAttribute('aria-pressed')).toBe('false')
  fireEvent.click(toggle)
  expect(toggle.getAttribute('aria-pressed')).toBe('true')
  expect(summary.textContent).toContain('4 working days')
  expect(summary.textContent).toContain('Sunday-Thursday')
  expect(screen.getByLabelText('Gantt critical path for Demo').textContent).toContain('5 days')
  fireEvent.click(toggle)
  expect(summary.textContent).toContain('5 working days')
  expect(summary.textContent).toContain('Monday-Friday')
  expect(JSON.stringify(store.getState())).toBe(before)
})


it('loads saved Gantt workweek and holiday exceptions into the initial working-day analysis', () => {
  const store = createWorkspaceStore(new MemoryStore())
  const ids = ['saved-p', 'saved-t']
  const commands = createWorkspaceCommands(store, {
    nextId: () => ids.shift() ?? 'unexpected-id',
    now: () => '2026-10-17T01:00:00.000Z',
  })
  const project = commands.addProject('Saved calendar')
  const task = commands.addTask(project.id, 'Across weekend')
  commands.changeTaskStartDate(task.id, '2026-10-18')
  commands.changeTaskDueDate(task.id, '2026-10-19')
  const before = JSON.stringify(store.getState())
  render(<WorkspaceRoot store={store} commands={commands} initialViewPreferences={{
    ...createDefaultViewPreferences(), projectView: project.id, viewMode: 'timeline',
    ganttWorkingWeek: 'sun-thu', ganttNonWorkingDates: ['2026-10-19'],
  }} />)
  fireEvent.click(screen.getByRole('button', { name: 'Show Gantt working-day analysis' }))
  const summary = screen.getByLabelText('Gantt working-day critical path for Saved calendar')
  expect(summary.textContent).toContain('1 working days')
  expect(summary.textContent).toContain('Sunday-Thursday')
  expect(summary.textContent).toContain('1 excluded date')
  expect(screen.getByText('Use Sunday-Thursday Gantt workweek', { selector: 'button' }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByText('Remove Gantt non-working date 2026-10-19', { selector: 'button' })).toBeTruthy()
  expect(JSON.stringify(store.getState())).toBe(before)
})

it('reveals optional derived Gantt working dates without changing Task schedules', () => {
  const { store } = renderCriticalGanttWorkspace()
  const before = JSON.stringify(store.getState())
  fireEvent.click(screen.getByRole('button', { name: 'Show Gantt working-day analysis' }))
  expect(screen.queryByLabelText('Gantt projected working dates for Alpha')).toBeNull()
  const toggle = screen.getByText('Show Gantt projected working dates', { selector: 'button' })
  fireEvent.click(toggle)
  expect(toggle.getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByLabelText('Gantt projected working dates for Alpha').textContent).toContain(
    'Earliest 2026-10-19 to 2026-10-20',
  )
  expect(screen.getByLabelText('Gantt projected working dates for Beta').textContent).toContain(
    'Earliest 2026-10-21 to 2026-10-23',
  )
  expect(screen.queryByLabelText('Gantt projected working dates for Unscheduled')).toBeNull()
  fireEvent.click(toggle)
  expect(screen.queryByLabelText('Gantt projected working dates for Alpha')).toBeNull()
  expect(JSON.stringify(store.getState())).toBe(before)
})

it('keeps short durations visible and preserves dates when changing Gantt periods', () => {
  const { store } = renderCriticalGanttWorkspace()
  const before = store.getState().tasks
  const ranges = within(screen.getByRole('group', { name: 'Timeline range' }))
  fireEvent.click(ranges.getByRole('button', { name: 'Year' }))
  expect(screen.getByLabelText('Schedule bar for Side task').getAttribute('data-short')).toBe('true')
  fireEvent.click(ranges.getByRole('button', { name: 'Next period' }))
  expect(screen.queryByLabelText('Schedule bar for Side task')).toBeNull()
  fireEvent.click(ranges.getByRole('button', { name: 'Fit' }))
  expect(screen.getByLabelText('Schedule bar for Side task').textContent).toBe('1d')
  expect(store.getState().tasks).toEqual(before)
})
