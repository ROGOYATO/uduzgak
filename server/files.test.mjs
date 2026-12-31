import { existsSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { startService } from '../test/server.mjs'

let app, ada, bob, robot
beforeEach(async () => {
  app = await startService()
  ada = await app.signUp('ada')
  bob = await app.signUp('bob')
  await ada.call('create', 'ada/Robot', { folder: true })
  for (const name of ['Tasks.list', 'Plan.md', 'Talk.chat', 'People.people']) {await ada.call('create', 'ada/Robot/' + name, {})}
  robot = await ada.offer('Robot')
})
afterEach(() => app.stop())

const disk = (...path) => app.files('ada', 'Robot', ...path)
const share = (person, access, path = 'ada/Robot') => ada.status('people', path, { person, access })
const limit = (item, access, path = 'ada/Robot') => ada.status('people', path, { item, access })
/** The folder as bob sees it, or nothing when it is closed to him. */
const seen = async () => (await bob.connect('ada', robot)).node
const names = nodes => nodes.map(node => node.name)
const visible = async () => names((await seen()).children)
const settle = () => new Promise(resolve => {setTimeout(resolve, 1100)})

it('keeps everything as real files whose extension decides the type', async () => {
  expect(readdirSync(disk()).sort()).toEqual(['People.people', 'Plan.md', 'Talk.chat', 'Tasks.list'])
  const { children } = await ada.json('tree')
  expect(children[1]).toMatchObject({ name: 'Robot', kind: 'folder', access: 'edit', sharedWith: 0, id: robot })
  expect(Object.fromEntries(children[1].children.map(node => [node.name, node.kind])))
    .toEqual({ 'People.people': 'people', 'Plan.md': 'doc', 'Talk.chat': 'chat', 'Tasks.list': 'list' })
  writeFileSync(disk('By hand.list'), '- [ ] Written in another editor\n')
  expect((await ada.json('list', 'ada/Robot/By hand.list')).tasks[0].title).toBe('Written in another editor')
})

it('keeps a home folder private until a People file shares part of it', async () => {
  await ada.call('create', 'ada/Diary.note', { content: 'Secret' })
  expect(names((await bob.json('tree')).children)).toEqual(['My files.server'])
  expect(await bob.connect('ada', robot)).toEqual({ id: robot, state: 'closed' })
  for (const path of ['ada', 'ada/Diary.note', 'ada/Robot', 'ada/Robot/Plan.md']) {
    expect(await bob.status(path.endsWith('ada') || path.endsWith('Robot') ? 'people' : 'text', path)).toBe(404)
  }
  await share('bob', 'edit')
  expect(await seen()).toMatchObject({ name: 'Robot', access: 'edit' })
  expect(await bob.status('text', 'ada/Diary.note')).toBe(404)
  expect(await bob.status('text', 'ada/Robot/Plan.md')).toBe(200)
})

it('enforces view and edit for every operation', async () => {
  await share('bob', 'view')
  await ada.upload('ada/Robot', 'a.bin', 'bytes')
  const change = [
    ['list', 'Tasks.list', { add: { title: 'No' } }], ['chat', 'Talk.chat', { message: 'No' }], ['meet', 'Talk.chat', { action: 'join' }],
    ['text', 'Plan.md', { content: 'No', revision: '' }], ['create', 'New.list', {}], ['move', 'Plan.md', { to: 'ada/Robot/Other.md' }],
    ['delete', 'Plan.md', {}],
  ]
  for (const [operation, name, body] of change) {
    expect([operation, await bob.status(operation, 'ada/Robot/' + name, body)]).toEqual([operation, 403])
  }
  expect((await bob.upload('ada/Robot', 'b.bin', 'x')).status).toBe(403)
  expect(await (await bob.call('file', 'ada/Robot/a.bin')).text()).toBe('bytes')
  await share('bob', 'edit')
  expect(await bob.status('list', 'ada/Robot/Tasks.list', { add: { title: 'Yes' } })).toBe(200)
  expect(await bob.status('people', 'ada/Robot', { person: 'bob', access: 'edit' })).toBe(403)
  expect(await bob.status('delete', 'ada/Robot/People.people', {})).toBe(403)
})

it('lets the owner choose what a People file shares', async () => {
  await share('bob', 'edit')
  await limit('Plan.md', 'view')
  await limit('Talk.chat', 'none')
  expect(await visible()).toEqual(['People.people', 'Plan.md', 'Tasks.list'])
  expect(await bob.status('chat', 'ada/Robot/Talk.chat')).toBe(404)
  expect(await bob.status('delete', 'ada/Robot/Plan.md', {})).toBe(403)
  await limit(undefined, 'none')
  await limit('Tasks.list', 'edit')
  expect(await visible()).toEqual(['Plan.md', 'Tasks.list'])
  expect(JSON.parse(readFileSync(disk('People.people'), 'utf8'))).toEqual({
    people: { bob: 'edit' }, shares: { 'Plan.md': 'view', 'Talk.chat': 'none', '*': 'none', 'Tasks.list': 'edit' },
  })
  expect(await limit('Missing.md', 'none')).toBe(404)
})

it('lets a deeper People file raise, lower or block a person', async () => {
  await ada.call('create', 'ada/Robot/Parts', { folder: true })
  await ada.call('create', 'ada/Robot/Parts/In.note', {})
  await share('bob', 'view')
  await share('bob', 'edit', 'ada/Robot/Parts')
  expect(await bob.status('create', 'ada/Robot/Parts/Mine.note', {})).toBe(200)
  expect(await bob.status('create', 'ada/Robot/Mine.note', {})).toBe(403)
  await share('bob', 'none', 'ada/Robot/Parts')
  expect(await bob.status('text', 'ada/Robot/Parts/In.note')).toBe(404)
  await share('bob', null, 'ada/Robot/Parts')
  expect(await bob.status('text', 'ada/Robot/Parts/In.note')).toBe(200)
  // Only the People file of the shared folder itself lets someone in.
  await share('bob', 'view', 'ada/Robot/Parts')
  await share('bob', null)
  expect(await bob.status('text', 'ada/Robot/Parts/In.note')).toBe(404)
})

it('shares nothing from a People file with a mistake, and recovers after a manual fix', async () => {
  await share('bob', 'edit')
  writeFileSync(disk('People.people'), '{"people":{"bob":"admin"}}')
  await settle()
  expect(await bob.status('text', 'ada/Robot/Plan.md')).toBe(404)
  expect(await ada.json('people', 'ada/Robot')).toMatchObject({ invalid: true })
  expect(await share('bob', 'edit')).toBe(409)
  writeFileSync(disk('People.people'), '{"people":{"bob":"view"}}')
  await settle()
  expect(await bob.status('text', 'ada/Robot/Plan.md')).toBe(200)
})

it('stops sharing when the People file is deleted', async () => {
  await share('bob', 'edit')
  const { undo } = await ada.json('delete', 'ada/Robot/People.people', {})
  expect(await bob.connect('ada', robot)).toEqual({ id: robot, state: 'missing' })
  await ada.call('restore', 'ada/Robot/People.people', { id: undo })
  expect(await seen()).toBeDefined()
})

it('shows members but only shows the owner what is hidden', async () => {
  await app.signUp('cem')
  await share('bob', 'edit')
  await share('cem', 'none')
  await limit('Talk.chat', 'none')
  expect(await bob.json('people', 'ada/Robot')).toMatchObject({ owner: 'ada', items: [], members: [{ username: 'bob', access: 'edit', here: true }] })
  expect((await ada.json('people', 'ada/Robot')).members).toHaveLength(2)
  expect(await share('../x', 'view')).toBe(400)
  expect(await share('ada', 'view')).toBe(400)
  expect(await bob.status('people', 'ada/Robot', { leave: true })).toBe(200)
  expect(await seen()).toBeUndefined()
})

it('keeps the setting of an item that is renamed, moved, deleted and restored', async () => {
  await share('bob', 'edit')
  await limit('Plan.md', 'none')
  await ada.call('create', 'ada/Robot/Parts', { folder: true })
  expect(await ada.status('move', 'ada/Robot/Plan.md', { to: 'ada/Robot/Parts/Secret.md' })).toBe(200)
  expect(await bob.status('text', 'ada/Robot/Parts/Secret.md')).toBe(404)
  const { undo } = await ada.json('delete', 'ada/Robot/Parts/Secret.md', {})
  expect(await bob.status('restore', 'ada/Robot/Parts/Secret.md', { id: undo })).toBe(404)
  expect(await ada.status('restore', 'ada/Robot/Parts/Secret.md', { id: undo })).toBe(200)
  expect(await bob.status('text', 'ada/Robot/Parts/Secret.md')).toBe(404)
  expect(await bob.status('delete', 'ada/Robot/Parts', {})).toBe(403)
  expect(existsSync(disk('Parts', 'Secret.md'))).toBe(true)
})

it('refuses names and moves that would break the folders', async () => {
  const attempts = [
    ['create', 'ada/../bob/x.note', {}], ['create', 'ada/.trash', { folder: true }], ['create', 'ada/A.list', { folder: true }],
    ['create', 'ada/Other.people', {}], ['create', 'ada/People.people', {}], ['create', 'ada/Two.server', {}],
    ['create', 'ada/Robot/My.server', {}], ['create', 'ada/Robot/My.folders', {}], ['move', 'ada/My files.server', { to: 'ada/Robot/My files.server' }],
    ['delete', 'ada/My files.server', {}], ['create', 'ada/plain', {}], ['create', 'ada', { folder: true }],
    ['create', 'ada/Robot/Talk.chat/In.note', {}], ['move', 'ada/Robot', { to: 'ada/Robot/Robot' }], ['move', 'ada', { to: 'eve' }],
    ['move', 'ada/Robot/Plan.md', { to: 'ada/Robot/Plan.list' }], ['move', 'ada/Robot/Plan.md', { to: 'bob/Plan.md' }],
    ['delete', 'ada', {}],
  ]
  for (const [operation, path, body] of attempts) {
    expect([operation, path, await ada.status(operation, path, body)]).toEqual([operation, path, 400])
  }
  expect(await ada.status('create', 'ada/Robot/Plan.md', {})).toBe(409)
  expect(await ada.status('move', 'ada/Robot/Plan.md', { to: 'ada/Robot/plan.md' })).toBe(200)
  symlinkSync('/etc', disk('Link'))
  expect(await ada.status('file', 'ada/Robot/Link/passwd')).toBe(404)
  expect(await ada.status('file', 'ada/Robot/People.people')).toBe(404)
})

it('protects text from overwriting someone else’s change', async () => {
  const path = 'ada/Robot/Plan.md'
  const { revision } = await ada.json('text', path)
  const saved = await ada.json('text', path, { content: '# Plan', revision })
  expect(await ada.status('text', path, { content: 'Old', revision })).toBe(409)
  expect(await ada.json('text', path)).toEqual({ content: '# Plan', revision: saved.revision })
})

it('edits a list through its text file', async () => {
  const path = 'ada/Robot/Tasks.list'
  const { id } = await ada.json('list', path, { add: { title: 'Order motors !high @bob due:2027-01-08' } })
  await ada.call('list', path, { add: { title: 'Second' } })
  await ada.call('list', path, { id, changes: { status: 'doing', assignee: null, note: 'Two' } })
  await ada.call('list', path, { id, before: null })
  expect(readFileSync(disk('Tasks.list'), 'utf8')).toBe('- [ ] Second\n- [/] Order motors !high due:2027-01-08\n    Two\n')
  for (const body of [{ id, changes: { due: '2027-02-30' } }, { id, changes: { status: 'x' } }, { id, changes: { title: ' ' } }, { id }, {}]) {
    expect(await ada.status('list', path, body)).toBe(400)
  }
  expect(await ada.status('list', path, { id: '1:Gone', remove: true })).toBe(404)
})

it('stores messages and attachments inside the chat', async () => {
  const path = 'ada/Robot/Talk.chat'
  await share('bob', 'edit')
  for (let index = 1; index <= 61; index++) {await ada.call('chat', path, { message: 'Message ' + index })}
  await bob.upload(path, 'photo.png', 'one', 'chat')
  await bob.upload(path, 'photo.png', 'two', 'chat')
  await ada.upload(path, 'messages.jsonl', 'fake', 'chat')
  const { messages, more } = await ada.json('chat', path)
  expect([messages.length, more]).toEqual([60, true])
  expect(messages.slice(-3).map(post => [post.author, post.filename])).toEqual([['bob', 'photo.png'], ['bob', 'photo 2.png'], ['ada', 'messages 2.jsonl']])
  const older = await ada.json('chat?before=' + messages[0].id, path)
  expect([older.messages.map(post => post.id), older.more]).toEqual([[1, 2, 3, 4], false])
  expect(await (await ada.call('file', path + '/photo 2.png')).text()).toBe('two')
  expect(await ada.status('file', path + '/messages.jsonl')).toBe(404)
})

it('numbers uploads and never lets one act as access rules', async () => {
  const upload = async name => (await (await ada.upload('ada/Robot', name, 'x')).json()).name
  expect(await upload('a.txt')).toBe('a.txt')
  expect(await upload('a.txt')).toBe('a 2.txt')
  expect(await upload('People.people')).toBe('People.people.txt')
  expect(await upload('Mine.server')).toBe('Mine.server.txt')
  expect(await upload('../../x:y.txt')).toBe('-..-x-y.txt')
  const response = await ada.call('file', 'ada/Robot/a.txt')
  expect(response.headers.get('content-type')).toBe('application/octet-stream')
  expect(response.headers.get('content-disposition')).toBe('attachment')
})

it('introduces up to six participants for a call', async () => {
  const path = 'ada/Robot/Talk.chat'
  await share('bob', 'edit')
  const first = await ada.json('meet', path, { action: 'join' })
  const second = await bob.json('meet', path, { action: 'join' })
  const sync = { action: 'sync', signals: [], seen: [] }
  await bob.call('meet', path, { ...sync, ...second, signals: [{ to: first.id, sdp: 'offer' }] })
  expect(await ada.json('meet', path, { ...sync, ...first })).toEqual([{ id: second.id, author: 'bob', audio: false, video: false, sdp: 'offer' }])
  expect(await ada.json('chat', path)).toMatchObject({ meeting: 2 })
  expect(await bob.status('meet', path, { ...sync, id: first.id, ticket: second.ticket })).toBe(410)
})
