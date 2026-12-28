/** @vitest-environment jsdom */

import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import {
  addCustomFieldOption,
  createCustomField,
} from './domain/custom-field'
import { createProject } from './domain/project'
import { createTask } from './domain/task'
import { createDefaultViewPreferences } from './domain/view-preferences'
import { loadViewPreferences, saveViewPreferences } from './persistence/view-preferences-storage'
import { loadWorkspace, saveWorkspace } from './persistence/workspace-storage'

import { MemoryStore } from './MemoryStore.test-helper'

import { BrowserApp } from './BrowserApp'

function buildWorkspace() {
  const project = createProject({
    id: 'project-1',
    name: 'Robotics Research',
    now: '2026-09-13T08:40:00.000Z',
  })
  const team = createCustomField({
    id: 'field-team',
    name: 'Team',
    type: 'text',
    now: '2026-09-13T08:40:01.000Z',
  })
  const score = createCustomField({
    id: 'field-score',
    name: 'Score',
    type: 'number',
    now: '2026-09-13T08:40:02.000Z',
  })
  const phase = addCustomFieldOption(
    addCustomFieldOption(
      createCustomField({
        id: 'field-phase',
        name: 'Phase',
        type: 'select',
        now: '2026-09-13T08:40:03.000Z',
      }),
      { id: 'option-draft', name: 'Draft' },
    ),
    { id: 'option-review', name: 'Review' },
  )
  const alpha = {
    ...createTask({
      id: 'task-alpha',
      projectId: project.id,
      title: 'Alpha task',
      now: '2026-09-13T08:41:00.000Z',
    }),
    customFieldValues: {
      [team.id]: 'Camera team',
      [score.id]: 2,
      [phase.id]: 'option-review',
    },
  }
  const beta = {
    ...createTask({
      id: 'task-beta',
      projectId: project.id,
      title: 'Beta task',
      now: '2026-09-13T08:42:00.000Z',
    }),
    customFieldValues: {
      [team.id]: 'Lidar team',
      [score.id]: 1,
      [phase.id]: 'option-draft',
    },
  }

  return {
    project,
    team,
    score,
    phase,
    workspace: {
      projects: [project],
      tasks: [alpha, beta],
      customFields: [team, score, phase],
    },
  }
}

function change(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

describe('BrowserApp Custom Field filtering and sorting', () => {
  it('filters visible Tasks, sorts them by Custom Field, and persists the active preference state', () => {
    const storage = new MemoryStore()
    const { workspace, team, score, phase } = buildWorkspace()
    saveWorkspace(storage, workspace)

    render(
      <BrowserApp
        storage={storage}
        runtime={{
          nextId: () => 'unused-id',
          now: () => '2026-09-13T08:50:00.000Z',
        }}
      />,
    )

    change('Sort tasks', `custom:${score.id}`)
    expect(
      screen.getAllByLabelText(/^Select task /).map((input) =>
        input.getAttribute('aria-label'),
      ),
    ).toEqual(['Select task Beta task', 'Select task Alpha task'])

    change('Custom field filter', team.id)
    change('Filter custom field Team', 'camera')
    expect(screen.getByLabelText('Select task Alpha task')).toBeTruthy()
    expect(screen.queryByLabelText('Select task Beta task')).toBeNull()

    change('Custom field filter', phase.id)
    change('Filter custom field Phase', 'option-review')
    fireEvent.click(screen.getByLabelText('Select all visible tasks'))
    expect(screen.getByText('1 task selected')).toBeTruthy()
    expect(
      (screen.getByLabelText<HTMLInputElement>('Select task Alpha task'))
        .checked,
    ).toBe(true)

    change('Task view', 'timeline')
    expect(screen.getByRole('button', { name: 'Open details for Alpha task' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Open details for Beta task' })).toBeNull()

    const persisted = loadViewPreferences(storage)
    expect(persisted.customFieldFilter).toEqual({
      fieldId: phase.id,
      fieldType: 'select',
      value: 'option-review',
    })
    expect(persisted.customFieldSortFieldId).toBe(score.id)
    expect(loadWorkspace(storage)).toEqual(workspace)
  }, 15_000)

  it('restores persisted Custom Field filter and sort state after reload', () => {
    const storage = new MemoryStore()
    const { workspace, score, phase } = buildWorkspace()
    saveWorkspace(storage, workspace)
    saveViewPreferences(storage, {
      ...createDefaultViewPreferences(),
      customFieldFilter: {
        fieldId: phase.id,
        fieldType: 'select',
        value: 'option-review',
      },
      customFieldSortFieldId: score.id,
    })

    render(
      <BrowserApp
        storage={storage}
        runtime={{
          nextId: () => 'unused-id',
          now: () => '2026-09-13T08:51:00.000Z',
        }}
      />,
    )

    expect(
      (screen.getByLabelText<HTMLSelectElement>('Custom field filter')).value,
    ).toBe(phase.id)
    expect(
      (screen.getByLabelText<HTMLSelectElement>('Filter custom field Phase'))
        .value,
    ).toBe('option-review')
    expect((screen.getByLabelText<HTMLSelectElement>('Sort tasks')).value).toBe(
      `custom:${score.id}`,
    )
  })

  it('treats deleted Custom Field preference references as inactive', () => {
    const storage = new MemoryStore()
    const { workspace } = buildWorkspace()
    saveWorkspace(storage, workspace)
    saveViewPreferences(storage, {
      ...createDefaultViewPreferences(),
      customFieldFilter: {
        fieldId: 'deleted-field',
        fieldType: 'text',
        value: 'camera',
      },
      customFieldSortFieldId: 'deleted-field',
    })

    render(
      <BrowserApp
        storage={storage}
        runtime={{
          nextId: () => 'unused-id',
          now: () => '2026-09-13T08:52:00.000Z',
        }}
      />,
    )

    expect(screen.getByLabelText('Select task Alpha task')).toBeTruthy()
    expect(screen.getByLabelText('Select task Beta task')).toBeTruthy()
    expect(
      (screen.getByLabelText<HTMLSelectElement>('Custom field filter')).value,
    ).toBe('')
    expect((screen.getByLabelText<HTMLSelectElement>('Sort tasks')).value).toBe(
      'created',
    )
  })
})
