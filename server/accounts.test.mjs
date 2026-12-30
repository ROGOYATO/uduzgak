import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { demoPassword } from '../shared/demo-users.mjs'
import { password, startServer } from '../test/server.mjs'

const signupKey = 'a sign-up key for the tests'
let app
afterEach(() => app.stop())

it('signs in, survives a restart and signs out', async () => {
  app = await startServer()
  const ada = await app.signUp(' Ada ')
  expect(ada.username).toBe('ada')
  expect(readdirSync(app.files)).toEqual(['ada'])
  app.restart()
  expect(await ada.status('tree')).toBe(200)
  const again = await app.enter('login', { username: 'ada', password })
  await app.send('account/logout', { cookie: again.cookie, body: {} })
  expect(await again.status('tree')).toBe(401)
  expect(await ada.status('tree')).toBe(200)
})

it('refuses weak sign-ups and wrong passwords', async () => {
  app = await startServer()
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
  app = await startServer()
  const ada = await app.signUp('ada')
  const { cookie } = ada
  const headers = { 'X-Account': 'ada' }
  expect((await app.send('tree', { cookie, headers: { ...headers, Origin: 'http://evil.example' } })).status).toBe(403)
  expect((await app.send('tree', { cookie, headers: { ...headers, 'X-Uduzgak': '' } })).status).toBe(403)
  expect((await app.send('tree', { cookie, headers: { 'X-Account': 'bob' } })).status).toBe(401)
  expect((await app.send('tree', { headers })).status).toBe(401)
})

it('needs the sign-up key from another computer', async () => {
  app = await startServer({ signupKey })
  const attempt = async (key, username = 'ada') => (await app.send('account/register',
    { body: { username, password, key }, headers: { 'X-Forwarded-For': '203.0.113.5' } })).status
  expect(await attempt(undefined)).toBe(403)
  expect(await attempt('wrong')).toBe(403)
  expect(await attempt(signupKey)).toBe(200)
})

it('offers demo users that share a folder, on this computer only', async () => {
  app = await startServer({ demo: true })
  const [ada, bob, cem] = await Promise.all(['demo-ada', 'demo-bob', 'demo-cem']
    .map(username => app.enter('login', { username, password: demoPassword })))
  expect((await ada.json('tree')).children.map(node => node.name)).toEqual(['Groceries.list', 'Robot project'])
  expect((await bob.json('tree')).shared[0].children.map(node => node.name)).toEqual(['General.chat', 'Hardware', 'People.people', 'Plan.md', 'Tasks.list'])
  const list = 'demo-ada/Robot project/Tasks.list'
  expect(await bob.status('list', list, { add: { title: 'Hi' } })).toBe(200)
  expect(await bob.status('delete', 'demo-ada/Robot project/Plan.md', {})).toBe(403)
  expect(await cem.status('list', list, { add: { title: 'Hi' } })).toBe(403)
  const remote = await app.send('account/login', { body: { username: 'demo-ada', password: demoPassword }, headers: { 'X-Forwarded-For': '203.0.113.5' } })
  expect(remote.status).toBe(401)
  expect(readdirSync(join(app.files, 'demo-ada', 'Robot project'))).toContain('Budget.note')
})
