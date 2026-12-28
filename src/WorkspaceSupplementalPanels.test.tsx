/** @vitest-environment jsdom */
import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { WorkspaceSupplementalPanels } from './WorkspaceSupplementalPanels'
import { createWorkspaceCommands } from './application/workspace-commands'
import { createWorkspaceStore } from './application/workspace-store'
import { deriveDashboardViewModel } from './domain/dashboard'
import { deriveWorkspaceReportingSnapshot } from './domain/reporting'
import { emptyWorkspace } from './domain/workspace'

it('renders supplemental sections without duplicating the Task workspace', () => {
  const storage = { getItem: () => null, setItem: () => undefined }
  const commands = createWorkspaceCommands(createWorkspaceStore(storage), {
    nextId: () => 'id', now: () => '2026-10-19T00:00:00.000Z',
  })
  const dashboard = deriveDashboardViewModel(deriveWorkspaceReportingSnapshot(emptyWorkspace, '2026-10-19'))
  render(<WorkspaceSupplementalPanels reportDate="2026-10-19" state={emptyWorkspace} dashboard={dashboard} commands={commands} runAction={action => {action(); return true}} />)
  for (const name of ['Dashboard', 'Goals', 'Automations']) {
    expect(screen.getByRole('region', { name })).toBeTruthy()
  }
  expect(screen.queryByRole('main', { name: 'Workspace main' })).toBeNull()
})
