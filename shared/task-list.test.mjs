import { expect, it } from 'vitest'
import { editTasks, parseTasks, serializeTasks } from './task-list.mjs'

const text = `# Prototype

- [ ] Order motors !high @ada due:2027-01-08
    Ask for the 12 V version.

    Two per wheel.
- [/] Test the battery
- [x] Pick a frame

Keep this line.
`

it('reads tasks from a Markdown checklist', () => {
  expect(parseTasks(text)).toEqual([
    { id: '1:Order motors', title: 'Order motors', status: 'todo', priority: 'high', assignee: 'ada', due: '2027-01-08',
      note: 'Ask for the 12 V version.\n\nTwo per wheel.' },
    { id: '1:Test the battery', title: 'Test the battery', status: 'doing', note: undefined },
    { id: '1:Pick a frame', title: 'Pick a frame', status: 'done', note: undefined },
  ])
})

it('keeps every other line when a task changes, moves or goes away', () => {
  const changed = editTasks(text, { id: '1:Order motors', changes: { status: 'done', due: undefined, note: 'Bought.' } }).text
  expect(changed).toContain('# Prototype\n\n- [x] Order motors !high @ada\n    Bought.\n- [/] Test')
  expect(changed).toContain('\nKeep this line.\n')
  const moved = editTasks(text, { id: '1:Order motors', before: null })
  expect(parseTasks(moved.text).map(task => task.title)).toEqual(['Test the battery', 'Pick a frame', 'Order motors'])
  expect(parseTasks(moved.text)[2].note).toContain('Two per wheel.')
  expect(moved.index).toBe(2)
  const back = editTasks(moved.text, { id: '1:Order motors', before: '1:Test the battery' })
  expect(back).toEqual({ text, index: 0 })
  expect(editTasks(text, { id: '1:Order motors', remove: true }).text).toBe('# Prototype\n\n- [/] Test the battery\n- [x] Pick a frame\n\nKeep this line.\n')
})

it('tells tasks with the same title apart and reports missing ones', () => {
  const twins = '- [ ] Call\n- [ ] Call\n'
  expect(editTasks(twins, { id: '2:Call', changes: { status: 'done' } }).text).toBe('- [ ] Call\n- [x] Call\n')
  expect(editTasks(twins, { id: '3:Call', remove: true })).toBeUndefined()
  expect(editTasks(twins, { id: '1:Call', before: '9:Gone' })).toBeUndefined()
})

it('keeps a checkbox in a note inside the note', () => {
  const written = serializeTasks([{ title: 'Pack', note: '- [ ] Socks\n  - [x] Shoes' }])
  expect(parseTasks(written)).toEqual([{ id: '1:Pack', title: 'Pack', status: 'todo', note: '- [ ] Socks\n  - [x] Shoes' }])
})

it('leaves text that only looks like a tag in the title', () => {
  expect(parseTasks('- [ ] Mail @bob @ada\n- [ ] Pay due:2027-13-40\n- [ ] !high\n').map(({ title, assignee }) => [title, assignee]))
    .toEqual([['Mail @bob', 'ada'], ['Pay due:2027-13-40', undefined], ['!high', undefined]])
})

it('keeps Windows line endings', () => {
  expect(editTasks('Top\r\n- [ ] A\r\n', { add: { title: 'B', status: 'todo' } }).text).toBe('Top\r\n- [ ] A\r\n- [ ] B\r\n')
})
