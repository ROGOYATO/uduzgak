import { withDemoTeam } from './demo-team.mjs'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createServer } from 'node:http'
import { afterEach, beforeEach, it, expect } from 'vitest'
import { teamDirectory, teamService } from './team.mjs'

const key = 'test-team-key-never-used-for-production'
const headers = { Authorization: 'Bearer ' + key }
let team
let server
let url
beforeEach(async () => {
  team = teamService(':memory:', key)
  server = createServer((req, res) => team.handle(req, res))
  await new Promise(resolve => {server.listen(0, '127.0.0.1', resolve)})
  url = 'http://127.0.0.1:' + server.address().port + '/team/'
})
afterEach(async () => {
  await new Promise(resolve => {server.close(resolve)})
  team.close()
})
function post(body, path = 'channels/general', extra = {}) {
  return fetch(url + path, { method: 'POST', headers: { ...headers, ...extra }, body })
}
it('requires the team key for channel, post and file access', async () => {
  for (const path of ['channels', 'channels/general', 'files/1']) {
    expect((await fetch(url + path)).status).toBe(401)
  }
  expect((await post('bad/path', 'channels')).status).toBe(400)
  expect((await post('not json')).status).toBe(400)
  expect((await post(JSON.stringify({ author: 'A', message: '  ' }))).status).toBe(400)
})
it('separates channel history and rejects invitation posts', async () => {
  expect(await (await post('Design', 'channels')).json()).toEqual(['general', 'design'])
  expect((await post(JSON.stringify({ author: 'A', meet: true }))).status).toBe(400)
  const message = JSON.stringify({ author: 'A', message: 'Hello' })
  const first = await (await post(message, 'channels/design')).json()
  const second = await (await post(message, 'channels/design')).json()
  expect(await (await fetch(url + 'channels/general', { headers })).json()).toEqual([])
  expect(await (await fetch(url + 'channels/design?before=' + second.id, { headers })).json()).toEqual([first])
})
it('round trips binary content without including it in the timeline', async () => {
  const bytes = new Uint8Array([0, 255, 13, 10])
  const entry = await (await post(bytes, 'channels/general', {
    'Content-Type': 'application/octet-stream', 'X-Author': 'Ada', 'X-Filename': encodeURIComponent('çizim.bin'),
  })).json()
  expect(entry).toMatchObject({ filename: 'çizim.bin', size: 4 })
  expect(entry).not.toHaveProperty('content')
  const response = await fetch(url + 'files/' + entry.id, { headers })
  expect(response.headers.get('Content-Disposition')).toBe('attachment')
  expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes)
})

function change(data) {return post(JSON.stringify(data), 'tasks')}
it('shares task changes by id and rejects invalid or stale edits', async () => {
  const first = await (await change({ action: 'add', title: ' Review ' })).json()
  expect(first).toEqual([{ id: 1, title: 'Review', done: 0 }])
  expect((await change({ action: 'set', id: 1, done: 'false' })).status).toBe(400)
  expect(await (await change({ action: 'set', id: 1, done: true })).json()).toEqual([{ id: 1, title: 'Review', done: 1 }])
  expect(await (await change({ action: 'delete', id: 1 })).json()).toEqual([])
  await change({ action: 'add', title: 'Another' })
  expect((await change({ action: 'delete', id: 1 })).status).toBe(404)
})

it('isolates tasks, files and chat across teams, including after reopening', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'team-test-'))
  try {
    const keys = { Robotics: key, 'Tasarım': key + '-other' }
    expect(() => teamDirectory(dir, { One: key, Two: key })).toThrow()
    function reopen() {
      team.close()
      team = teamDirectory(dir, keys)
    }
    reopen()
    for (const name of ['info', 'tasks', 'files']) {expect((await fetch(url + name)).status).toBe(401)}
    const other = { Authorization: 'Bearer ' + keys.Tasarım }
    const info = await (await fetch(url + 'info', { headers })).json()
    expect(info.name).toBe('Robotics')
    await post(JSON.stringify({ action: 'add', title: 'Calibrate' }), 'tasks')
    await post('test', 'channels/general', {
      'Content-Type': 'application/octet-stream', 'X-Author': 'Ada', 'X-Filename': 'data.txt',
    })
    reopen()
    expect(await (await fetch(url + 'info', { headers })).json()).toEqual(info)
    for (const name of ['tasks', 'files', 'channels/general']) {
      expect(await (await fetch(url + name, { headers })).json()).toHaveLength(1)
      expect(await (await fetch(url + name, { headers: other })).json()).toEqual([])
    }
    expect((await fetch(url + 'files/1', { headers: other })).status).toBe(404)
    expect((await fetch(url + 'tasks', { headers: { ...other, 'X-Team': info.id } })).status).toBe(401)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

function meet(data, channel = 'general') {
  return post(JSON.stringify(data), 'channels/' + channel + '/meet')
}
it('keeps meeting signals private to their recipient and out of channel history', async () => {
  await post('design', 'channels')
  expect((await fetch(url + 'channels/general/meet', { method: 'POST' })).status).toBe(401)
  expect((await meet({ action: 'join', author: 'A' }, 'missing')).status).toBe(404)
  const a = await (await meet({ action: 'join', author: 'A' })).json()
  const b = await (await meet({ action: 'join', author: 'B' })).json()
  const sync = { action: 'sync', signals: [], seen: [] }
  expect((await meet({ ...sync, ...a }, 'design')).status).toBe(410)
  expect((await meet({ ...sync, ...a, ticket: b.ticket })).status).toBe(410)
  const signal = { to: b.id, sdp: 'offer' }
  const peers = await (await meet({ ...sync, ...a, signals: [signal], audio: true })).json()
  expect(peers).toEqual([{ id: b.id, author: 'B', video: false, audio: false }])
  const c = await (await meet({ action: 'join', author: 'C' })).json()
  const recipients = await (await meet({ ...sync, ...b })).json()
  expect(recipients[0]).toEqual({ id: a.id, author: 'A', video: false, audio: true, sdp: 'offer' })
  expect((await (await meet({ ...sync, ...c })).json())[0]).not.toHaveProperty('sdp')
  expect((await (await meet({ ...sync, ...b, seen: [a.id] })).json())[0]).not.toHaveProperty('sdp')
  const history = await fetch(url + 'channels/general', { headers })
  expect(history.headers.get('x-meet-count')).toBe('3')
  expect(await history.json()).toEqual([])
  expect((await meet({ ...b, action: 'leave' })).ok).toBe(true)
  expect((await meet({ ...sync, ...b })).status).toBe(410)
  expect(await (await meet({ ...sync, ...a })).json()).toHaveLength(1)
})

it('limits each channel independently and releases a seat on leave', async () => {
  await post('design', 'channels')
  const request = { action: 'join', author: 'Member' }
  const first = await (await meet(request)).json()
  for (let n = 1; n < 6; n++) {expect((await meet(request)).ok).toBe(true)}
  expect((await meet(request)).status).toBe(409)
  expect((await meet(request, 'design')).ok).toBe(true)
  await meet({ ...first, action: 'leave' })
  expect((await meet(request)).ok).toBe(true)
})

it('shares an ephemeral local demo across tabs without exposing the configured team', async () => {
  team = withDemoTeam(team, teamService)
  const open = () => fetch(url + 'demo', { method: 'POST', headers: { Origin: new URL(url).origin } })
  expect((await post('', 'demo', { Origin: 'https://example.org' })).status).toBe(403)
  expect((await post('', 'demo', { Origin: new URL(url).origin, 'X-Forwarded-For': '192.0.2.1' })).status).toBe(403)
  const { token } = await (await open()).json()
  expect(token).not.toBe(key)
  expect((await (await open()).json()).token).toBe(token)
  const demo = { Authorization: 'Bearer ' + token }
  expect((await (await fetch(url + 'info', { headers: demo })).json()).name).toBe('Demo team')
  await post('test', 'channels', demo)
  expect(await (await fetch(url + 'channels', { headers: demo })).json()).toEqual(['general', 'test'])
  expect(await (await fetch(url + 'channels', { headers })).json()).toEqual(['general'])
  team.close()
  team = withDemoTeam(teamService(':memory:', key), teamService)
  expect((await fetch(url + 'info', { headers: demo })).status).toBe(401)
  const renewed = await (await open()).json()
  expect(await (await fetch(url + 'channels', { headers: { Authorization: 'Bearer ' + renewed.token } })).json()).toEqual(['general'])
})
