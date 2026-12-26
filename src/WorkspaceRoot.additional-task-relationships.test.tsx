/** @vitest-environment jsdom */
import { openTaskDetails, openTaskActions } from './openTaskDetails.test-helper'
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { createWorkspaceCommands } from './application/workspace-commands'
import { createWorkspaceStore } from './application/workspace-store'
import { WorkspaceRoot } from './WorkspaceRoot'

const sourceTitle = 'Draft experiment plan'
const targetLabel = `Relationship target from ${sourceTitle}`

function change(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

function click(name: string) {
  fireEvent.click(screen.getByText(name, { selector: 'button' }))
}

it('creates, summarizes, retries, deletes and reloads all relationship types', () => {
  const data = new Map<string, string>()
  let reject = false
  let id = 0
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem(key: string, value: string) {
      if (reject) {throw new Error('Storage unavailable')}
      data.set(key, value)
    },
  }
  const runtime = { nextId: () => String(++id), now: () => '2026-10-04T15:30:00.000Z' }
  const store = createWorkspaceStore(storage)
  const commands = createWorkspaceCommands(store, runtime)
  const project = commands.addProject('Robotics Research')
  const source = commands.addTask(project.id, sourceTitle)
  const camera = commands.addTask(project.id, 'Calibrate camera')
  const run = commands.addTask(project.id, 'Run experiment')
  const stale = commands.addTask(project.id, 'Obsolete task')
  const first = render(<WorkspaceRoot store={store} commands={commands} />)
  openTaskDetails(sourceTitle)
  const add = () => fireEvent.click(screen.getByRole('button', { name: `Add relationship from ${sourceTitle}` }))

  change(targetLabel, camera.id)
  reject = true
  add()
  expect(screen.getByRole('alert').textContent).toContain('Storage unavailable')
  expect(screen.getByLabelText(targetLabel)).toHaveProperty('value', camera.id)
  expect(store.getState().relationships).toBeUndefined()
  reject = false
  add()
  expect(screen.getByLabelText(targetLabel)).toHaveProperty('value', '')
  expect(screen.getByText('Blocks Calibrate camera')).toBeTruthy()
  openTaskDetails('Calibrate camera')
  expect(screen.getByText(`Blocked by ${sourceTitle}`)).toBeTruthy()
  openTaskDetails(sourceTitle)

  change(`Relationship type from ${sourceTitle}`, 'related')
  change(targetLabel, run.id)
  add()
  expect(screen.getByText('Related to Run experiment')).toBeTruthy()
  openTaskDetails('Run experiment')
  expect(screen.getByText(`Related to ${sourceTitle}`)).toBeTruthy()
  openTaskDetails(sourceTitle)
  expect(screen.getByLabelText(`Relationship summary for ${sourceTitle}`).textContent).toBe('Blocks 1; Blocked by 0; Related 1')
  const related = store.getState().relationships?.find(relationship => relationship.type === 'related')
  if (!related) {throw new Error('Expected related relationship')}
  reject = true
  click(`Delete relationship ${related.id}`)
  expect(store.getState().relationships).toHaveLength(2)
  expect(screen.getByRole('alert').textContent).toContain('Storage unavailable')
  reject = false
  click(`Delete relationship ${related.id}`)
  expect(store.getState().relationships).toHaveLength(1)

  for (const [type, targetId] of [['duplicates', camera.id], ['references', run.id]]) {
    change(`Relationship type from ${sourceTitle}`, type)
    change(targetLabel, targetId)
    add()
  }
  expect(screen.getByText('Duplicates Calibrate camera')).toBeTruthy()
  openTaskDetails('Calibrate camera')
  expect(screen.getByText(`Duplicated by ${sourceTitle}`)).toBeTruthy()
  openTaskDetails(sourceTitle)
  expect(screen.getByText('References Run experiment')).toBeTruthy()
  openTaskDetails('Run experiment')
  expect(screen.getByText(`Referenced by ${sourceTitle}`)).toBeTruthy()
  openTaskDetails(sourceTitle)
  expect(screen.getByLabelText(`Relationship summary for ${sourceTitle}`).textContent).toBe(
    'Blocks 1; Blocked by 0; Related 0; Duplicates 1; Duplicated by 0; References 1; Referenced by 0',
  )
  change(targetLabel, stale.id)
  change('Task view', 'board')
  change('Task view', 'list')
  expect(screen.getByLabelText(targetLabel)).toHaveProperty('value', stale.id)
  openTaskActions('Obsolete task')
  fireEvent.click(screen.getByRole('button', { name: 'Archive task Obsolete task' }))
  expect(screen.getByLabelText(targetLabel)).toHaveProperty('value', '')
  add()
  expect(screen.getByRole('alert').textContent).toContain('Select a relationship target task')
  expect(store.getState().relationships?.every(relationship => relationship.sourceTaskId === source.id)).toBe(true)
  expect(store.getState().relationships).toHaveLength(3)

  first.unmount()
  const reloaded = createWorkspaceStore(storage)
  render(<WorkspaceRoot store={reloaded} commands={createWorkspaceCommands(reloaded, runtime)} />)
  openTaskDetails(sourceTitle)
  expect(screen.getByText('Blocks Calibrate camera')).toBeTruthy()
  expect(screen.getByText('Duplicates Calibrate camera')).toBeTruthy()
  expect(screen.getByText('References Run experiment')).toBeTruthy()
  for (const relationship of reloaded.getState().relationships ?? []) {click(`Delete relationship ${relationship.id}`)}
  expect(reloaded.getState()).not.toHaveProperty('relationships')
}, 30_000)
