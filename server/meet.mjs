import { randomUUID } from 'node:crypto'
import { reject } from './http.mjs'

const invalid = () => reject(400, 'That meeting request is not valid.')

function iceServers() {
  if (!process.env.UDUZGAK_ICE_SERVERS) {return []}
  try {
    const servers = JSON.parse(process.env.UDUZGAK_ICE_SERVERS)
    if (Array.isArray(servers) && servers.every(server => typeof server?.urls === 'string' &&
      /^(stun|turn|turns):\S+$/.test(server.urls))) {
      return servers.map(({ urls, username, credential }) => ({ urls, username, credential }))
    }
  } catch { /* Never print a configuration containing relay credentials. */ }
  throw new Error('UDUZGAK_ICE_SERVERS must be an array of ICE server objects with one URL each')
}

// Participants connect to each other. The server passes on connection descriptions, never media.
export function createMeetings() {
  const servers = iceServers()
  const rooms = new Map()
  let nextId = 0

  function remove(chat, member) {
    const room = rooms.get(chat)
    room.delete(member.id)
    for (const other of room.values()) {other.pending.delete(member.id)}
    if (!room.size) {rooms.delete(chat)}
  }

  function expire() {
    for (const [chat, room] of rooms) {
      for (const member of room.values()) {
        if (Date.now() - member.lastSeen > 30_000) {remove(chat, member)}
      }
    }
  }
  const timer = setInterval(expire, 5000)
  timer.unref()

  function exchange(chat, input) {
    const room = rooms.get(chat) ?? new Map()
    if (input.action === 'join') {
      if (room.size >= 6 || (!room.size && rooms.size >= 100)) {reject(409, 'This meeting is full. Up to 6 people can join.')}
      const id = ++nextId
      const ticket = randomUUID()
      room.set(id, { id, ticket, author: input.author, audio: false, video: false, lastSeen: Date.now(), pending: new Map() })
      rooms.set(chat, room)
      return { id, ticket, servers }
    }
    const member = room.get(input.id)
    if (!member || member.ticket !== input.ticket) {reject(410, 'You left this meeting. Join again.')}
    if (input.action === 'leave') {
      remove(chat, member)
      return {}
    }
    if (input.action !== 'sync' || !Array.isArray(input.signals) || input.signals.length > 5 ||
      !Array.isArray(input.seen) || input.seen.length > 5) {invalid()}
    for (const signal of input.signals) {
      if (!Number.isSafeInteger(signal?.to) || signal.to === member.id ||
        typeof signal.sdp !== 'string' || !signal.sdp || signal.sdp.length > 32_768) {invalid()}
    }
    member.lastSeen = Date.now()
    member.audio = input.audio === true
    member.video = input.video === true
    for (const { to, sdp } of input.signals) {room.get(to)?.pending.set(member.id, sdp)}
    for (const id of input.seen) {member.pending.delete(id)}
    return Array.from(room.values()).filter(peer => peer !== member).map(({ id, author, audio, video }) =>
      ({ id, author, audio, video, sdp: member.pending.get(id) }))
  }

  return {
    exchange,
    count: chat => rooms.get(chat)?.size ?? 0,
    close() {clearInterval(timer); rooms.clear()},
  }
}
