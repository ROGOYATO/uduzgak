/** @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest'
import { startMeeting } from './meet-session'
import type { MeetingState } from './meet-session'

afterEach(() => {vi.unstubAllGlobals()})

function setup() {
  const session = { name: 'Design', author: 'Ada', token: 'test', id: '1' }
  const stop = vi.fn()
  const track = { kind: 'audio', stop }
  const capture = vi.fn(async () => ({ getTracks: () => [track] }))
  const actions: Array<string> = []
  vi.stubGlobal('MediaStream', class {
    tracks = new Set<typeof track>()
    addTrack(item: typeof track) {this.tracks.add(item)}
    removeTrack(item: typeof track) {this.tracks.delete(item)}
    getTracks() {return [...this.tracks]}
  })
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: capture } })
  vi.stubGlobal('fetch', async (url: string, init: { body: string }) => {
    expect(url).toBe('/team/channels/general/meet')
    const body: { action: string } = JSON.parse(init.body)
    actions.push(body.action)
    return Response.json(body.action === 'join' ? { id: 1, ticket: 'test', servers: [] } : [])
  })
  const updates: Array<MeetingState> = []
  const meeting = startMeeting(session, 'general', state => updates.push(state))
  return { meeting, capture, stop, actions, updates }
}

it('joins silently, releases the microphone on mute and ends all capture on leave', async () => {
  const { meeting, capture, stop, actions, updates } = setup()
  await vi.waitFor(() => expect(updates.at(-1)?.ready).toBe(true))
  expect(capture).not.toHaveBeenCalled()
  await meeting.toggle('audio')
  expect(capture).toHaveBeenCalledWith({ audio: true })
  expect(updates.at(-1)?.audio).toBe(true)
  await meeting.toggle('audio')
  expect(stop).toHaveBeenCalledTimes(1)
  expect(updates.at(-1)?.audio).toBe(false)
  await meeting.toggle('audio')
  meeting.leave()
  meeting.leave()
  expect(stop).toHaveBeenCalledTimes(2)
  expect(actions.filter(action => action === 'leave')).toHaveLength(1)
})

it('stops a device granted after the participant has left', async () => {
  const { meeting, stop, updates } = setup()
  await vi.waitFor(() => expect(updates.at(-1)?.ready).toBe(true))
  const pending = meeting.toggle('audio')
  meeting.leave()
  await pending
  expect(stop).toHaveBeenCalledTimes(1)
  expect(updates.some(state => state.audio)).toBe(false)
})
