/** @vitest-environment jsdom */
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { createWorkspaceCommands } from './application/workspace-commands'
import { createWorkspaceStore } from './application/workspace-store'
import type { KeyValueStore } from './persistence/workspace-storage'
import { WorkspaceRoot } from './WorkspaceRoot'
class MemoryStore implements KeyValueStore {
  private readonly data = new Map<string,string>()
  getItem(key:string) { return this.data.get(key) ?? null }
  setItem(key:string,value:string) { this.data.set(key,value) }
}
async function fixture() {
  const user=userEvent.setup()
  const store=createWorkspaceStore(new MemoryStore())
  let i=0
  const commands=createWorkspaceCommands(store,{nextId:()=>`id-${++i}`,now:()=> '2026-10-26T00:00:00.000Z'})
  const project=commands.addProject('Ordering')
  const alpha=commands.addTask(project.id,'Alpha')
  const beta=commands.addTask(project.id,'Beta')
  const gamma=commands.addTask(project.id,'Gamma')
  render(<WorkspaceRoot store={store} commands={commands}/>)
  await user.selectOptions(screen.getByLabelText('Sort tasks'),'manual')
  return { user, store, alpha, beta, gamma }
}
it('moves a Task after a sibling through a touch-friendly button',async()=>{
  const {user,store,alpha,beta,gamma}=await fixture()
  expect(screen.queryByRole('button',{name:'Move task Alpha after Gamma'})).toBeNull()
  await user.click(screen.getByRole('button',{name:'Reorder task Alpha'}))
  await user.click(screen.getByRole('button',{name:'Move task Alpha after Gamma'}))
  expect(store.getState().tasks.map(t=>t.id)).toEqual([beta.id,gamma.id,alpha.id])
  expect(screen.getByRole('status',{name:'Task reorder result'}).textContent).toContain('Moved Alpha after Gamma')
  expect(screen.getByRole('button',{name:'Reorder task Alpha'}).getAttribute('aria-expanded')).toBe('false')
  expect(document.activeElement).toBe(screen.getByRole('button',{name:'Reorder task Alpha'}))
})

it('moves a Task before a sibling through a touch-friendly button',async()=>{
  const {user,store,alpha,beta,gamma}=await fixture()
  expect(screen.queryByRole('button',{name:'Move task Gamma before Alpha'})).toBeNull()
  await user.click(screen.getByRole('button',{name:'Reorder task Gamma'}))
  await user.click(screen.getByRole('button',{name:'Move task Gamma before Alpha'}))
  expect(store.getState().tasks.map(t=>t.id)).toEqual([gamma.id,alpha.id,beta.id])
})

it('supports native drag-and-drop after a sibling',async()=>{
  const {store,alpha,beta,gamma}=await fixture()
  const dataTransfer={setData:(_kind:string,_id:string)=>{},getData:(_kind:string)=>alpha.id,effectAllowed:'move',dropEffect:'move'}
  fireEvent.dragStart(screen.getByLabelText('Drag task Alpha'),{dataTransfer})
  fireEvent.dragOver(screen.getByLabelText('Drop after task Gamma'),{dataTransfer})
  fireEvent.drop(screen.getByLabelText('Drop after task Gamma'),{dataTransfer})
  expect(store.getState().tasks.map(t=>t.id)).toEqual([beta.id,gamma.id,alpha.id])
})

it('restores the exact sibling position and invalidates undo on the next edit', async () => {
  const { user, store, alpha, beta, gamma } = await fixture()
  const order = () => store.getState().tasks.map(task => task.id)
  await user.click(screen.getByRole('button', { name: 'Move task Gamma up' }))
  expect(order()).toEqual([alpha.id, gamma.id, beta.id])
  await user.click(screen.getByRole('button', { name: 'Undo task reorder' }))
  expect(order()).toEqual([alpha.id, beta.id, gamma.id])
  expect(screen.queryByRole('button', { name: 'Undo task reorder' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Move task Alpha down' }))
  expect(screen.queryByRole('button', { name: 'Undo task reorder' })).toBeTruthy()
  await user.selectOptions(screen.getByLabelText('Priority for Beta'), 'high')
  expect(screen.queryByRole('button', { name: 'Undo task reorder' })).toBeNull()
  expect(order()).toEqual([beta.id, alpha.id, gamma.id])
})

it('reverses an eligible inline status edit and scopes delete confirmation to the selection', async () => {
  const { user, store, alpha } = await fixture()
  await user.selectOptions(screen.getByLabelText('Status for Alpha'), 'doing')
  await user.click(screen.getByRole('button', { name: 'Undo task status change' }))
  expect(store.getState().tasks.find(item => item.id === alpha.id)?.status).toBe('todo')
  await user.click(screen.getByLabelText('Select task Alpha'))
  expect(screen.getByLabelText('Select all visible tasks')).toHaveProperty('indeterminate', true)
  await user.click(screen.getByRole('button', { name: 'Delete selected tasks' }))
  await user.click(screen.getByLabelText('Select task Beta'))
  expect(screen.queryByRole('button', { name: 'Confirm delete selected tasks' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Apply bulk priority' }))
  expect(screen.getByLabelText('Bulk operation result').textContent).toBe('Updated 2 tasks')
})
