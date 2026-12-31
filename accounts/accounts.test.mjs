import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, expect, it } from 'vitest'
import { demoPassword } from '../shared/demo-users.mjs'
import { password, startService } from '../test/server.mjs'

let app
afterEach(() => app.stop())

it('signs in, survives a restart and signs out', async () => {
  app = await startService()
  const ada = await app.signUp(' Ada ')
  expect(ada.username).toBe('ada')
  expect(readdirSync(app.files('ada'))).toEqual(['My files.server'])
  app.restart()
  expect(await ada.status('tree')).toBe(200)
  const again = await app.enter('login', { username: 'ada', password })
  await app.send('account/logout', { cookie: again.cookie, body: {} })
  expect((await again.account('places')).status).toBe(401)
  expect(await ada.status('tree')).toBe(200)
})

it('refuses weak sign-ups and wrong passwords', async () => {
  app = await startService()
  await app.signUp('ada')
  const attempt = async (action, body) => (await app.send('account/' + action, { body })).status
  expect(await attempt('register', { username: 'ada', password })).toBe(409)
  expect(await attempt('register', { username: '../x', password })).toBe(400)
  expect(await attempt('register', { username: 'bob', password: 'short' })).toBe(400)
  expect(await attempt('login', { username: 'ada', password: password + '!' })).toBe(401)
  expect(await attempt('login', { username: 'nobody', password })).toBe(401)
  for (let index = 0; index < 20; index++) {await attempt('login', { username: 'ada', password: 1 })}
  expect(await attempt('login', { username: 'ada', password })).toBe(429)
})

it('rejects other sites and tabs that show another account', async () => {
  app = await startService()
  const ada = await app.signUp('ada')
  const { cookie } = ada
  const headers = { 'X-Account': 'ada' }
  expect((await app.send('places', { cookie, headers: { ...headers, Origin: 'http://evil.example' } })).status).toBe(403)
  expect((await app.send('places', { cookie, headers: { ...headers, 'X-Uduzgak': '' } })).status).toBe(403)
  expect((await app.send('places', { cookie, headers: { 'X-Account': 'bob' } })).status).toBe(401)
  expect((await app.send('places', { headers })).status).toBe(401)
})

it('counts attempts for each address behind a proxy', async () => {
  app = await startService()
  const attempt = async address => (await app.send('account/login', { body: { username: 'ada', password: 1 }, headers: { 'X-Forwarded-For': '1.1.1.1, ' + address } })).status
  for (let index = 0; index < 20; index++) {expect(await attempt('203.0.113.5')).toBe(401)}
  expect(await attempt('203.0.113.5')).toBe(429)
  expect(await attempt('203.0.113.6')).toBe(401)
})

it('offers demo users that share a folder, on this computer only', async () => {
  app = await startService({ demo: true })
  const [ada, bob, cem] = await Promise.all(['demo-ada', 'demo-bob', 'demo-cem']
    .map(username => app.enter('login', { username, password: demoPassword })))
  expect((await ada.json('tree')).children.map(node => node.name)).toEqual(['Diary.note', 'Groceries.list', 'Home', 'My files.server', 'Robot project'])
  const { id } = (await ada.json('server')).folders.find(folder => folder.offered)
  expect((await bob.connect('demo-ada', id)).node.children.map(node => node.name)).toEqual(['General.chat', 'Hardware', 'Meetings', 'People.people', 'Plan.md', 'Software', 'Tasks.list'])
  expect((await ada.json('list', 'demo-ada/Robot project/Tasks.list')).tasks[0].due).toMatch(/^\d{4}-\d\d-\d\d$/)
  const { messages } = await bob.json('chat', 'demo-ada/Robot project/General.chat')
  expect(messages).toHaveLength(12)
  expect(messages.at(-1).created).toBeLessThan(Date.now())
  const list = 'demo-ada/Robot project/Tasks.list'
  expect(await bob.status('list', list, { add: { title: 'Hi' } })).toBe(200)
  expect(await bob.status('delete', 'demo-ada/Robot project/Plan.md', {})).toBe(403)
  expect(await cem.status('list', list, { add: { title: 'Hi' } })).toBe(403)
  const remote = await app.send('account/login', { body: { username: 'demo-ada', password: demoPassword }, headers: { 'X-Forwarded-For': '203.0.113.5' } })
  expect(remote.status).toBe(401)
  expect(readdirSync(app.files('demo-ada', 'Robot project'))).toContain('Budget.note')
})

const servers = async person => (await (await person.account('places')).json()).servers.map(({ id }) => id)

it('replaces an older demo once, and leaves everyone else alone', async () => {
  app = await startService({ demo: true })
  const eve = await app.signUp('eve')
  const signIn = async () => app.enter('login', { username: 'demo-ada', password: demoPassword })
  const [before, own] = [await servers(await signIn()), await servers(eve)]
  expect(before).toHaveLength(2)
  app.restart()
  expect(await servers(await signIn())).toEqual(before)
  const db = new DatabaseSync(join(app.directory, 'accounts.sqlite'))
  db.exec('PRAGMA user_version=0')
  db.close()
  app.restart()
  const after = await servers(await signIn())
  expect(after).toHaveLength(2)
  expect(after).not.toEqual(before)
  expect(await servers(eve)).toEqual(own)
  expect(existsSync(join(app.directory, 'servers', before[0], 'files', 'Robot project'))).toBe(true)
})
