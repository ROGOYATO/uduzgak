import { mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { startService } from '../test/server.mjs'
import { openHost } from './host.mjs'

let app, ada, bob, robot
beforeEach(async () => {
  app = await startService()
  ada = await app.signUp('ada')
  bob = await app.signUp('bob', { server: false })
  await ada.call('create', 'ada/Robot', { folder: true })
  await ada.call('create', 'ada/Robot/Plan.md', { content: 'Go' })
  robot = await ada.offer('Robot')
})
afterEach(() => app.stop())

const protect = (secret, gives = 'view') => ada.status('password', 'ada/Robot', { password: secret, gives })
const enter = (person, secret) => person.status('join', 'ada', { folder: robot, password: secret })
const state = async person => (await person.connect('ada', robot)).state
const accountStatus = async (person, ...args) => (await person.account(...args)).status
const settle = () => new Promise(resolve => {setTimeout(resolve, 1100)})
const serverFile = () => app.files('ada', 'My files.server')

it('lets someone in with the folder password, once and with the chosen access', async () => {
  expect(await state(bob)).toBe('closed')
  expect(await enter(bob, 'open sesame')).toBe(403)
  expect(await protect('short')).toBe(400)
  expect(await protect('open sesame')).toBe(200)
  expect(readFileSync(serverFile(), 'utf8')).not.toContain('sesame')
  expect(await state(bob)).toBe('password')
  expect(await enter(bob, 'open says me')).toBe(403)
  expect(await enter(bob, 'open sesame')).toBe(200)
  expect(JSON.parse(readFileSync(app.files('ada', 'Robot', 'People.people'), 'utf8')).people).toEqual({ bob: 'view' })
  await protect(null)
  expect(await bob.status('text', 'ada/Robot/Plan.md')).toBe(200)
  expect(await bob.status('create', 'ada/Robot/New.note', {})).toBe(403)
})

it('keeps out someone who was removed, even with the password', async () => {
  await protect('open sesame', 'edit')
  await enter(bob, 'open sesame')
  const { members } = await ada.json('people', 'ada/Robot', { person: 'bob', access: null })
  expect(members).toMatchObject([{ username: 'bob', access: 'none' }])
  expect(await state(bob)).toBe('closed')
  expect(await enter(bob, 'open sesame')).toBe(403)
  await ada.call('people', 'ada/Robot', { person: 'bob', access: null })
  expect(await state(bob)).toBe('password')
})

it('slows down guessing', async () => {
  await protect('open sesame')
  for (let index = 0; index < 10; index++) {expect(await enter(bob, 'guess ' + index)).toBe(403)}
  expect(await enter(bob, 'open sesame')).toBe(429)
})

it('shows only the owner how a folder is shared, and lets only them change it', async () => {
  await protect('open sesame', 'edit')
  await enter(bob, 'open sesame')
  expect(await ada.json('people', 'ada/Robot')).toMatchObject({ invite: { id: robot, password: true, gives: 'edit' } })
  const attempts = [['tree'], ['server', 'ada'], ['raw', 'ada/Robot/Plan.md'], ['contents', 'ada/Robot'], ['raw', 'ada/Robot/x.note', 'x'],
    ['share', 'ada/Robot', { off: true }], ['password', 'ada/Robot', { password: null }], ['handover', 'ada/Robot', {}],
    ['delete', 'ada/Robot', {}]]
  for (const [operation, path = 'ada', body = undefined] of attempts) {
    expect([operation, await bob.status(operation, path, body)]).toEqual([operation, 403])
  }
  expect(await bob.status('move', 'ada/Robot', { to: 'ada/Mine' })).toBe(404)
})

it('follows renames, and keeps the ID while a folder is not shared', async () => {
  await ada.call('people', 'ada/Robot', { person: 'bob', access: 'edit' })
  await ada.call('move', 'ada/Robot', { to: 'ada/Machine' })
  expect((await bob.connect('ada', robot)).node).toMatchObject({ name: 'Machine', access: 'edit' })
  await ada.call('share', 'ada/Machine', { off: true })
  expect(await state(bob)).toBe('missing')
  expect(await bob.status('text', 'ada/Machine/Plan.md')).toBe(404)
  expect(await ada.offer('Machine')).toBe(robot)
  expect(await state(bob)).toBe('open')
  const { undo } = await ada.json('delete', 'ada/Machine', {})
  await ada.call('create', 'ada/Machine', { folder: true })
  expect(await ada.offer('Machine')).not.toBe(robot)
  await ada.call('move', 'ada/Machine', { to: 'ada/Other' })
  await ada.call('restore', 'ada/Machine', { id: undo })
  expect(await state(bob)).toBe('open')
  renameSync(app.files('ada', 'Machine'), app.files('ada', 'By hand'))
  await settle()
  expect(await state(bob)).toBe('missing')
  expect((await ada.json('server')).folders).toContainEqual({ name: 'Machine', id: robot, offered: false, password: false, missing: true })
  await ada.call('share', 'ada/By hand', { id: robot })
  expect((await bob.connect('ada', robot)).node.name).toBe('By hand')
})

it('keeps one server file when it is renamed', async () => {
  await ada.json('server')
  await ada.call('move', 'ada/My files.server', { to: 'ada/Lab.server' })
  await protect('open sesame')
  expect((await ada.json('tree')).children.filter(node => node.kind === 'server').map(node => node.name)).toEqual(['Lab.server'])
  expect(await state(bob)).toBe('password')
})

it('serves nothing while the server file has a mistake in it', async () => {
  await ada.call('people', 'ada/Robot', { person: 'bob', access: 'edit' })
  writeFileSync(serverFile(), '{')
  await settle()
  expect(await bob.status('text', 'ada/Robot/Plan.md')).toBe(404)
  expect(await ada.json('server')).toMatchObject({ invalid: true })
  expect(await ada.status('share', 'ada/Robot', { id: robot })).toBe(409)
})

it('hands a folder over to another server exactly as it is', async () => {
  await ada.call('create', 'ada/Robot/Talk.chat', {})
  await ada.call('create', 'ada/Robot/Empty', { folder: true })
  await ada.call('chat', 'ada/Robot/Talk.chat', { message: 'Hi' })
  await protect('open sesame', 'edit')
  const { files } = await ada.json('contents', 'ada/Robot')
  expect(files).toContainEqual({ path: ['Talk.chat', 'messages.jsonl'] })
  expect(files).toContainEqual({ path: ['Empty'], folder: true })
  const settings = await ada.json('handover', 'ada/Robot', {})
  expect(await state(bob)).toBe('missing')
  for (const { path, folder } of files) {
    const from = 'ada/Robot/' + path.join('/')
    if (!folder) {await ada.call('raw', 'ada/Copy/' + path.join('/'), new Uint8Array(await (await ada.call('raw', from)).arrayBuffer()))}
  }
  expect((await ada.json('chat', 'ada/Copy/Talk.chat')).messages[0].message).toBe('Hi')
  await ada.call('delete', 'ada/Robot', {})
  expect(await ada.status('share', 'ada/Copy', { ...settings, password: 'open sesame' })).toBe(400)
  await ada.call('share', 'ada/Copy', settings)
  expect(await enter(bob, 'open sesame')).toBe(200)
  expect(await bob.status('create', 'ada/Copy/New.note', {})).toBe(200)
})

it('accepts a pass only on its own server and only while it is valid', async () => {
  const eve = await app.signUp('eve')
  const [adas, eves] = ['ada', 'eve'].map(name => app.homes.get(name))
  const call = async (server, pass) => (await app.request(app.url + '/servers/' + server + '/api/connect?folders=' + robot, { headers: { Authorization: 'Bearer ' + pass } })).status
  const pass = await eve.passFor(adas)
  expect(await call(adas, pass)).toBe(200)
  expect(await call(eves, pass)).toBe(401)
  const [body, signature] = pass.split('.')
  const forged = Buffer.from(JSON.stringify({ user: 'ada', server: adas, expires: Date.now() + 1e6 })).toString('base64url')
  for (const wrong of [forged + '.' + signature, body, body + '.', 'x.y', '']) {expect(await call(adas, wrong)).toBe(401)}
})

it('lets only the owner of a server change where it and its folders are', async () => {
  const id = app.homes.get('ada')
  const status = accountStatus
  expect(await status(bob, 'folder-add', { server: id })).toBe(404)
  expect(await status(bob, 'server-remove', { id })).toBe(404)
  expect(await status(bob, 'server-address', { id, address: 'https://evil.example' })).toBe(409)
  await app.addServer(bob)
  expect(await status(bob, 'folder-move', { id: robot, server: app.homes.get('bob') })).toBe(404)
  for (const address of ['http://files.example.com', 'https://files.example.com/x', 'ftp://x', 'nonsense', undefined]) {
    expect([address, await status(bob, 'server-add', { address })]).toEqual([address, 400])
  }
  const { id: own } = await (await bob.account('server-add', { address: 'https://127.0.0.1' })).json()
  expect(await (await bob.account('reachable?server=' + own)).json()).toEqual({ reachable: false })
  await bob.account('server-remove', { id: own })
  expect(await status(bob, 'pass?server=' + own)).toBe(404)
  expect(await (await bob.account('places?folders=' + robot + ',nothing')).json()).toMatchObject({ folders: [{ id: robot, server: id }] })
})

it('connects a server of its own with the code it printed, and answers only the app', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'uduzgak-host-'))
  const options = { directory: join(directory, 'files'), settings: join(directory, 'settings', 'server.json'), app: 'https://app.example', key: (await (await fetch(app.url + '/api/key')).json()).key }
  let host = openHost(options)
  const server = createServer((req, res) => {void host.handle(req, res, req.url)})
  await new Promise(resolve => {server.listen(0, '127.0.0.1', resolve)})
  const address = 'http://127.0.0.1:' + server.address().port
  try {
    const { id } = await (await ada.account('server-add', { address })).json()
    const headers = { Authorization: 'Bearer ' + await ada.passFor(id) }
    const request = (path, body) => app.request(address + '/api/' + path, { headers, body })
    const status = async (...args) => (await request(...args)).status
    expect(await status('tree')).toBe(409)
    expect(await status('claim', { code: 'wrong', name: 'Lab' })).toBe(403)
    expect(await status('claim', { code: host.code, name: 'Lab' })).toBe(200)
    expect(await status('claim', { code: host.code, name: 'Lab' })).toBe(409)
    host.close()
    host = openHost(options)
    const answer = await app.request(address + '/api/tree', { headers: { ...headers, Origin: 'https://app.example' } })
    expect((await answer.json()).children.map(node => node.name)).toEqual(['Lab.server'])
    expect(answer.headers.get('access-control-allow-origin')).toBe('https://app.example')
    const other = await fetch(address + '/api/tree', { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } })
    expect(other.headers.get('access-control-allow-origin')).toBeNull()
  } finally {
    host.close()
    await new Promise(resolve => {
      server.close(resolve)
      server.closeAllConnections()
    })
    rmSync(directory, { recursive: true, force: true })
  }
})
