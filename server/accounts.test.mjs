import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { teamDirectory, teamService } from './team.mjs'
import { withAccounts } from './accounts.mjs'

const keys = { Design: 'first-team-integration-test', Research: 'other-team-integration-test' }
const registration = { username: 'Ada', password: 'local test password', key: keys.Design }
let directory, database, api, server, url
function open() {return withAccounts(teamDirectory(directory, keys), database, teamService)}
beforeEach(async () => {
  directory = mkdtempSync(join(tmpdir(), 'uduzgak-account-'))
  database = join(directory, 'accounts.sqlite')
  api = open()
  server = createServer((req, res) => api.handle(req, res))
  await new Promise(resolve => {server.listen(0, '127.0.0.1', resolve)})
  url = 'http://127.0.0.1:' + server.address().port
})
afterEach(async () => {
  await new Promise(resolve => {server.close(resolve)})
  api.close()
  rmSync(directory, { recursive: true })
})
function send(path, cookie = '', body, headers = {}) {
  return fetch(url + '/team/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { Cookie: cookie, 'X-Uduzgak': '1', Origin: url, 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}
function session(response) {
  expect(response.status).toBe(200)
  const header = response.headers.get('set-cookie')
  expect(header).toContain('HttpOnly')
  expect(header).toContain('SameSite=Strict')
  return header.split(';')[0]
}
it('restores multiple memberships after restart and signs out without leaving', async () => {
  const created = await send('account/register', '', registration)
  const cookie = session(created)
  const { teams } = await created.json()
  expect(teams).toEqual([{ name: 'Design', id: expect.any(String) }])
  const join = { username: 'ada', key: keys.Research }
  await send('account/join', cookie, join)
  await send('account/join', cookie, join)
  api.close()
  api = open()
  const restored = await (await send('account', cookie)).json()
  expect(restored.teams.map(team => team.name)).toEqual(['Design', 'Research'])
  expect(JSON.stringify(restored)).not.toContain(keys.Design)
  await send('account/logout', cookie, {})
  expect(await (await send('account', cookie)).json()).toEqual({ username: null, teams: [] })
  const login = await send('account/login', '', { username: 'ada', password: registration.password })
  const next = session(login)
  expect(next).not.toBe(cookie)
  expect(await login.json()).toEqual(restored)
  const leave = await send('account/leave', next, { username: 'ada', team: teams[0].id })
  expect((await leave.json()).teams).toEqual(restored.teams.slice(1))
  expect((await send('tasks', next, undefined, { 'X-Account': 'ada', 'X-Team': teams[0].id })).status).toBe(403)
})
it('enforces membership, binds authors to the signed-in account and expires sessions', async () => {
  const response = await send('account/register', '', registration)
  const cookie = session(response)
  const team = (await response.json()).teams[0]
  const headers = { 'X-Account': 'ada', 'X-Team': team.id }
  const post = await send('channels/general', cookie, { author: 'Other', message: 'Hello' }, headers)
  expect(await post.json()).toMatchObject({ author: 'ada', message: 'Hello' })
  const other = session(await send('account/register', '', { ...registration, username: 'Sam', key: keys.Research }))
  expect((await send('tasks', other, undefined, headers)).status).toBe(401)
  expect((await send('tasks', other, undefined, { ...headers, 'X-Account': 'sam' })).status).toBe(403)
  expect((await send('tasks', '', undefined, { ...headers, Authorization: 'Bearer ' + keys.Design })).status).toBe(401)
  const db = new DatabaseSync(database)
  db.exec('UPDATE sessions SET expires=0')
  db.close()
  expect((await send('tasks', cookie, undefined, headers)).status).toBe(401)
})
it('only returns usernames from the requested team to current members', async () => {
  const first = await send('account/register', '', registration)
  const ada = session(first)
  const design = (await first.json()).teams[0].id
  const second = await send('account/register', '', { ...registration, username: 'BoB', key: keys.Research })
  const bob = session(second)
  const research = (await second.json()).teams[0].id
  const members = (cookie, user, team) => send('members', cookie, undefined, { 'X-Account': user, 'X-Team': team })
  expect((await members('', 'ada', design)).status).toBe(401)
  expect((await members(ada, 'ada', research)).status).toBe(403)
  expect(await (await members(ada, 'ada', design)).json()).toEqual(['ada'])
  await send('account/join', bob, { username: 'bob', key: keys.Design })
  expect(await (await members(ada, 'ada', design)).json()).toEqual(['ada', 'bob'])
  expect(await (await members(bob, 'bob', research)).json()).toEqual(['bob'])
  await send('account/leave', bob, { username: 'bob', team: design })
  expect((await members(bob, 'bob', design)).status).toBe(403)
  expect(await (await members(ada, 'ada', design)).json()).toEqual(['ada'])
})
it('checks origin, invitation and credentials before creating sessions', async () => {
  const path = 'account/register'
  expect((await send(path, '', registration, { Origin: 'https://example.org' })).status).toBe(403)
  expect((await send(path, '', { ...registration, key: 'invalid' })).status).toBe(403)
  expect((await send(path, '', { ...registration, password: 'short' })).status).toBe(400)
  expect((await send(path, '', registration)).status).toBe(200)
  expect((await send(path, '', registration)).status).toBe(409)
  expect((await send('account/login', '', { username: 'ada', password: 'wrong password' })).status).toBe(401)
  for (let n = 0; n < 16; n++) {await send(path, '', {})}
  expect((await send(path, '', registration)).status).toBe(429)
})

it('inherits access down shared folders, limits invitations and blocks a whole branch', async () => {
  const ada = session(await send('account/register', '', registration))
  const bob = session(await send('account/register', '', { ...registration, username: 'bob', key: keys.Research }))
  const eve = session(await send('account/register', '', { ...registration, username: 'eve', key: keys.Research }))
  const create = async (name, parent) => (await (await send('account/create', ada, { name, username: 'ada', parent })).json()).created
  const root = await create('Robotics')
  const child = await create('Hardware', root)
  const deep = await create('Sensors', child)
  const as = (cookie, username, team, path = 'tasks', body) => send(path, cookie, body, { 'X-Account': username, 'X-Team': team })
  const manage = (team, action, username, enabled) => as(ada, 'ada', team, 'access', { action, username, enabled })
  expect((await as(bob, 'bob', deep)).status).toBe(403)
  expect((await manage(root, 'add', 'bob')).status).toBe(200)
  expect((await as(bob, 'bob', deep, 'tasks', { action: 'add', title: 'Review' })).status).toBe(200)
  const add = () => as(bob, 'bob', child, 'access', { action: 'add', username: 'eve' })
  expect((await add()).status).toBe(403)
  expect((await manage(root, 'invite', 'bob', true)).status).toBe(200)
  expect((await add()).status).toBe(200)
  expect((await as(eve, 'eve', root)).status).toBe(403)
  expect((await as(eve, 'eve', deep)).status).toBe(200)
  expect((await as(bob, 'bob', child, 'access', { action: 'block', username: 'eve' })).status).toBe(403)
  expect((await manage(child, 'invite', 'bob', false)).status).toBe(200)
  expect((await add()).status).toBe(403)
  expect((await manage(child, 'block', 'bob')).status).toBe(200)
  expect((await as(bob, 'bob', root)).status).toBe(200)
  for (const path of ['tasks', 'channels/general', 'channels/general/meet', 'members', 'files', 'files/1', 'access']) {
    expect((await as(bob, 'bob', deep, path)).status).toBe(403)
  }
  expect((await manage(deep, 'add', 'bob')).status).toBe(409)
  expect((await (await send('account', bob)).json()).teams.map(team => team.id)).not.toContain(child)
  expect((await manage(child, 'restore', 'bob')).status).toBe(200)
  api.close()
  api = open()
  expect(await (await as(bob, 'bob', deep)).json()).toMatchObject([{ title: 'Review' }])
  expect((await (await send('account', eve)).json()).teams.find(team => team.id === child)).not.toHaveProperty('parent')
})

it('keeps account IDs stable and requires approval before granting folder access', async () => {
  const create = username => send('account/register', '', { username, password: registration.password })
  const signUp = await create('ada')
  const ada = session(signUp)
  const { userId, teams } = await signUp.json()
  expect(teams).toEqual([])
  expect(userId).toMatch(/^[0-9a-f-]{36}$/)
  const bob = session(await create('bob'))
  const eve = session(await create('eve'))
  const team = (await (await send('account/create', ada, { username: 'ada', name: 'Build' })).json()).created
  const headers = username => ({ 'X-Account': username, 'X-Team': team })
  const join = () => send('account/request', bob, { username: 'bob', team })
  const access = (cookie, user, action, username) => send('access', cookie,
    action ? { action, username } : undefined, headers(user))
  const id = (await (await send('account', bob)).json()).userId
  expect(id).not.toBe(userId)
  expect((await access(ada, 'ada', 'approve', id)).status).toBe(404)
  expect((await join()).status).toBe(200)
  expect((await join()).status).toBe(200)
  expect((await send('directory', bob, undefined, headers('bob'))).status).toBe(403)
  const pending = (await (await access(ada, 'ada')).json()).filter(row => row.pending)
  expect(pending).toMatchObject([{ username: 'bob', id }])
  expect(await (await send('members', ada, undefined, headers('ada'))).json()).toEqual(['ada'])
  const eveId = (await (await send('account', eve)).json()).userId
  expect((await access(ada, 'ada', 'add', eveId)).status).toBe(200)
  expect((await access(eve, 'eve', 'approve', id)).status).toBe(403)
  expect((await (await access(eve, 'eve')).json()).some(row => row.pending)).toBe(false)
  expect((await access(ada, 'ada', 'reject', id)).status).toBe(200)
  expect((await access(ada, 'ada', 'approve', id)).status).toBe(404)
  await join()
  api.close()
  api = open()
  expect((await (await send('account', ada)).json()).userId).toBe(userId)
  expect((await access(ada, 'ada', 'approve', id)).status).toBe(200)
  expect((await send('directory', bob, undefined, headers('bob'))).status).toBe(200)
  await access(ada, 'ada', 'block', id)
  expect((await join()).status).toBe(409)
  expect((await send('directory', bob, undefined, headers('bob'))).status).toBe(403)
})
