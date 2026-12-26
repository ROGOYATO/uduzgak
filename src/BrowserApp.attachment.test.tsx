/** @vitest-environment jsdom */

import { openTaskDetails } from './openTaskDetails.test-helper'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { BrowserApp } from './BrowserApp'
import { createProject } from './domain/project'
import { createTask } from './domain/task'
import { loadWorkspace, saveWorkspace } from './persistence/workspace-storage'

import type { KeyValueStore } from './persistence/workspace-storage'

class MemoryStore implements KeyValueStore {
  private readonly values = new Map<string, string>()

  getItem(key: string) {
    return this.values.get(key) ?? null
  }

  setItem(key: string, value: string) {
    this.values.set(key, value)
  }
}

function attachedWorkspace(title: string) {
  const project = createProject({
    id: 'project-1',
    name: 'Project',
    now: '2026-09-16T08:00:00.000Z',
  })
  const task = createTask({
    id: 'task-1',
    projectId: project.id,
    title,
    now: '2026-09-16T08:00:00.000Z',
  })

  return { project, task }
}

describe('BrowserApp Task attachment metadata', () => {
  it('adds, persists, reloads, and deletes metadata for ordinary and empty files', async () => {
    const storage = new MemoryStore()
    const { project, task } = attachedWorkspace('Attachment task')
    saveWorkspace(storage, { projects: [project], tasks: [task] })
    expect(loadWorkspace(storage).tasks.map((candidate) => candidate.title)).toEqual([
      'Attachment task',
    ])

    const user = userEvent.setup()
    let id = 0
    const runtime = {
      nextId: () => `attachment-${++id}`,
      now: () => '2026-09-16T09:00:00.000Z',
    }
    const first = render(<BrowserApp storage={storage} runtime={runtime} />)
    openTaskDetails('Attachment task')
    expect(screen.getByText('Attachment task', { selector: 'button' })).toBeTruthy()

    const input = screen.getByLabelText<HTMLInputElement>(
      'Add attachment for Attachment task',
    )
    const file = new File(['hello'], 'report.pdf', {
      type: 'application/pdf',
    })
    await user.upload(input, file)

    expect(loadWorkspace(storage).tasks[0]?.attachments).toEqual([
      {
        id: 'attachment-1',
        name: 'report.pdf',
        sizeBytes: 5,
        mediaType: 'application/pdf',
        addedAt: '2026-09-16T09:00:00.000Z',
      },
    ])
    expect(screen.getByText('report.pdf')).toBeTruthy()
    expect(
      screen.getByText('Attachment metadata only. File content is not stored.'),
    ).toBeTruthy()

    await user.upload(input, new File([], 'empty.txt'))
    const empty = loadWorkspace(storage).tasks[0]?.attachments?.[1]
    expect(empty).toEqual({
      id: 'attachment-2', name: 'empty.txt', sizeBytes: 0,
      addedAt: '2026-09-16T09:00:00.000Z',
    })
    expect(empty).not.toHaveProperty('path')
    expect(empty).not.toHaveProperty('content')

    first.unmount()
    render(<BrowserApp storage={storage} runtime={runtime} />)
    openTaskDetails('Attachment task')
    expect(screen.getByText('report.pdf')).toBeTruthy()
    expect(screen.getByText('empty.txt')).toBeTruthy()

    await user.click(screen.getByLabelText('Delete attachment report.pdf from Attachment task'))
    expect(loadWorkspace(storage).tasks[0]?.attachments).toEqual([empty])
    await user.click(screen.getByLabelText('Delete attachment empty.txt from Attachment task'))
    expect(loadWorkspace(storage).tasks[0]).not.toHaveProperty('attachments')
  })
})
