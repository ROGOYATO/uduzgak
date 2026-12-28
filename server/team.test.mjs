import { createServer } from 'node:http'
import { afterEach, beforeEach, it, expect } from 'vitest'
import { teamService } from './team.mjs'

const key = 'test-team-key-never-used-for-production'
const headers = { Authorization: 'Bearer ' + key }
let team
let server
let url
beforeEach(async () => {
  team = teamService(':memory:', key)
  server = createServer(team.handle)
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
it('separates channels and generates unique meeting invitations', async () => {
  expect(await (await post('Design', 'channels')).json()).toEqual(['general', 'design'])
  const message = JSON.stringify({ author: 'A', meet: true })
  const first = await (await post(message, 'channels/design')).json()
  const second = await (await post(message, 'channels/design')).json()
  expect(first.meeting).toMatch(/^uduzgak-/)
  expect(first.meeting).not.toBe(second.meeting)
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
