/** @vitest-environment jsdom */

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import type { BackupDownloadFile } from './browser/backup-download'
import { createKnowledgeDocument } from './domain/knowledge-document'
import { createProject } from './domain/project'
import { createTask } from './domain/task'
import { createDefaultViewPreferences } from './domain/view-preferences'
import {
  loadViewPreferences,
  saveViewPreferences,
} from './persistence/view-preferences-storage'
import { loadWorkspace, saveWorkspace } from './persistence/workspace-storage'

import { MemoryStore } from './MemoryStore.test-helper'

import { BrowserApp } from './BrowserApp'

describe('BrowserApp backup export', () => {
  it('downloads current workspace and view preferences without mutating persisted state', async () => {
    const user = userEvent.setup()
    const storage = new MemoryStore()
    const project = createProject({
      id: 'project-1',
      name: 'Robotics Research',
      now: '2026-09-25T09:00:00.000Z',
    })
    const task = createTask({
      id: 'task-1',
      projectId: project.id,
      title: 'Prepare demo',
      now: '2026-09-25T09:05:00.000Z',
    })

    const legacyDocument = createKnowledgeDocument({
      id: 'doc-1', title: 'Release handbook', kind: 'doc',
      content: '  Original steps\n', projectId: project.id, sourceOfTruth: true,
    })
    saveWorkspace(storage, {
      knowledgeDocuments: [legacyDocument],
      projects: [project],
      tasks: [task],
    })
    saveViewPreferences(storage, createDefaultViewPreferences())

    const downloads: Array<BackupDownloadFile> = []

    render(
      <BrowserApp
        storage={storage}
        runtime={{
          nextId: () => 'unused-id',
          now: () => '2026-09-25T09:15:30.123Z',
        }}
        backupDownload={(file) => {
          downloads.push(file)
        }}
      />,
    )

    expect(screen.queryByRole('link', { name: 'Knowledge' })).toBeNull()
    expect(document.getElementById('workspace-knowledge')).toBeNull()
    const page = screen.getByText(legacyDocument.title).closest('a')
    expect(page?.getAttribute('href')).toBe('#workspace-pages/doc-1')
    const summary = screen.getByLabelText('Lists in Robotics Research')
    expect(summary.closest('details')?.contains(page ?? null)).toBe(true)
    await user.click(summary)
    await user.click(screen.getByRole('link', { name: legacyDocument.title }))
    expect(await screen.findByLabelText('Page content')).toHaveProperty('value', legacyDocument.content)
    await user.click(screen.getByRole('link', { name: 'View tasks' }))
    await user.selectOptions(screen.getByLabelText('Status for Prepare demo'), 'doing')
    await user.type(screen.getByLabelText('Search tasks'), 'demo')

    const workspaceBefore = loadWorkspace(storage)
    expect(workspaceBefore.knowledgeDocuments).toEqual([legacyDocument])
    expect(workspaceBefore.tasks[0].status).toBe('doing')
    const preferencesBefore = loadViewPreferences(storage)

    await user.click(screen.getByRole('button', { name: 'Export backup' }))

    expect(downloads).toHaveLength(1)
    expect(downloads[0]?.filename).toBe(
      'yonlek-backup-2026-09-25T09-15-30-123Z.json',
    )

    expect(JSON.parse(downloads[0]?.contents ?? '')).toEqual({
      version: 1,
      exportedAt: '2026-09-25T09:15:30.123Z',
      workspace: workspaceBefore,
      viewPreferences: preferencesBefore,
    })

    expect(loadWorkspace(storage)).toEqual(workspaceBefore)
    expect(loadViewPreferences(storage)).toEqual(preferencesBefore)
  })
})
