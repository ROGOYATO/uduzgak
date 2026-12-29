import { randomUUID } from 'node:crypto'

function reject(status) {
  throw Object.assign(new Error('Invalid meeting request'), { status })
}

function iceServers() {
  if (!process.env.MEET_ICE_SERVERS) {return []}
  try {
    const servers = JSON.parse(process.env.MEET_ICE_SERVERS)
    if (Array.isArray(servers) && servers.every(server => typeof server?.urls === 'string' &&
      /^(stun|turn|turns):\S+$/.test(server.urls))) {
      return servers.map(({ urls, username, credential }) => ({ urls, username, credential }))
    }
  } catch { /* Never print a configuration containing relay credentials. */ }
  throw new Error('MEET_ICE_SERVERS must be an array of ICE server objects with one URL each')
}

// One instance per team. The server exchanges connection descriptions, never media.
export function createMeetings() {
  const servers = iceServers()
  const rooms = new Map()
  let nextId = 0

  function remove(channel, member) {
    const room = rooms.get(channel)
    room.delete(member.id)
    for (const other of room.values()) {other.pending.delete(member.id)}
    if (!room.size) {rooms.delete(channel)}
  }

  function expire() {
    for (const [channel, room] of rooms) {
      for (const member of room.values()) {
        if (Date.now() - member.lastSeen > 30_000) {remove(channel, member)}
      }
    }
  }
  const timer = setInterval(expire, 5000)
  timer.unref()

  function exchange(channel, input) {
    const room = rooms.get(channel) ?? new Map()
    if (input?.action === 'join') {
      if (typeof input.author !== 'string' || !input.author.trim() || input.author.length > 60) {reject(400)}
      if (room.size >= 6 || (!room.size && rooms.size >= 100)) {reject(409)}
      const id = ++nextId
      const ticket = randomUUID()
      room.set(id, { id, ticket, author: input.author.trim(), audio: false, video: false, lastSeen: Date.now(), pending: new Map() })
      rooms.set(channel, room)
      return { id, ticket, servers }
    }
    const member = room.get(input?.id)
    if (!member || member.ticket !== input.ticket) {reject(410)}
    if (input.action === 'leave') {
      remove(channel, member)
      return {}
    }
    if (input.action !== 'sync' || !Array.isArray(input.signals) || input.signals.length > 5 ||
      !Array.isArray(input.seen) || input.seen.length > 5) {reject(400)}
    for (const signal of input.signals) {
      if (!Number.isSafeInteger(signal?.to) || signal.to === member.id ||
        typeof signal.sdp !== 'string' || !signal.sdp || signal.sdp.length > 32_768) {reject(400)}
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
    count: channel => rooms.get(channel)?.size ?? 0,
    close() {clearInterval(timer); rooms.clear()},
  }
}
