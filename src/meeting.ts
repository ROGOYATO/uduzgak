import { meet } from './api'
import type { Attendee } from './api'
import { messageOf } from './hooks'

type Source = 'audio' | 'video'
export interface Participant extends Attendee { stream: MediaStream; state: RTCPeerConnectionState }
interface Peer {
  connection: RTCPeerConnection
  stream: MediaStream
  pending?: string
  started: number
}
interface Membership { id: number; ticket: string; servers: Array<RTCIceServer> }
export interface MeetingState {
  local: MediaStream
  members: Array<Participant>
  audio: boolean
  video: boolean
  ready: boolean
  busy?: Source
  error?: string
}

function connect(servers: Array<RTCIceServer>): Peer {
  const connection = new RTCPeerConnection({ iceServers: servers })
  const peer: Peer = { connection, stream: new MediaStream(), started: Date.now() }
  connection.ontrack = event => peer.stream.addTrack(event.track)
  // Send a complete description once, with all gathered candidates.
  connection.onicecandidate = event => {
    if (!event.candidate) {peer.pending = connection.localDescription?.sdp}
  }
  return peer
}

async function negotiate(connection: RTCPeerConnection, offerer: boolean, local: MediaStream, sdp?: string) {
  if (connection.remoteDescription) {return}
  if (offerer && connection.localDescription) {
    if (sdp) {await connection.setRemoteDescription({ type: 'answer', sdp })}
    return
  }
  if (offerer) {
    connection.addTransceiver('audio')
    connection.addTransceiver('video')
  } else {
    if (!sdp) {return}
    await connection.setRemoteDescription({ type: 'offer', sdp })
  }
  // Reserve both senders even when joining with devices off. Toggling only replaces tracks.
  for (const transceiver of connection.getTransceivers()) {
    transceiver.direction = 'sendrecv'
    const track = local.getTracks().find(item => item.kind === transceiver.receiver.track.kind)
    if (track) {await transceiver.sender.replaceTrack(track)}
  }
  await connection.setLocalDescription()
}

/** Joins the call of a chat. Sound and video go straight between the participants. */
export function startMeeting(path: string, render: (state: MeetingState) => void) {
  const peers = new Map<number, Peer>()
  const local = new MediaStream()
  const state: MeetingState = { local, members: [], audio: false, video: false, ready: false }
  let membership: Membership | undefined
  let timer: number
  let closed = false
  function show() {
    if (!closed) {render({ ...state })}
  }

  function leave() {
    if (closed) {return}
    closed = true
    clearTimeout(timer)
    for (const track of local.getTracks()) {track.stop()}
    for (const peer of peers.values()) {peer.connection.close()}
    peers.clear()
    if (membership) {
      const { id, ticket } = membership
      void meet(path, { action: 'leave', id, ticket }).catch(() => { /* Server expires lost clients. */ })
    }
  }

  function fail(error: unknown) {
    if (closed) {return}
    leave()
    render({ local, audio: false, video: false, ready: false, members: [], error: messageOf(error) })
  }

  async function sync(joined: Membership) {
    const { id, ticket, servers } = joined
    const signals = []
    const seen = []
    for (const [to, peer] of peers) {
      if (peer.pending) {signals.push({ to, sdp: peer.pending })}
      if (peer.connection.remoteDescription) {seen.push(to)}
    }
    const members = await meet<Array<Attendee>>(path, { action: 'sync', id, ticket, signals, seen, audio: state.audio, video: state.video })
    if (closed) {return}
    for (const { to } of signals) {
      const peer = peers.get(to)
      if (peer) {peer.pending = undefined}
    }
    for (const [other, peer] of peers) {
      if (!members.some(member => member.id === other)) {
        peer.connection.close()
        peers.delete(other)
      }
    }
    const participants: Array<Participant> = []
    for (const member of members) {
      if (closed) {return}
      const peer = peers.get(member.id) ?? connect(servers)
      peers.set(member.id, peer)
      // Each pair has one offerer, the participant who joined later.
      await negotiate(peer.connection, id > member.id, local, member.sdp)
      const status = peer.connection.connectionState
      const timedOut = (status === 'new' || status === 'connecting') && Date.now() - peer.started > 20_000
      participants.push({ ...member, stream: peer.stream, state: timedOut ? 'failed' : status })
    }
    if (closed) {return}
    state.members = participants
    state.ready = true
    show()
    timer = window.setTimeout(() => {void sync(joined).catch(fail)}, 900)
  }

  async function join() {
    const joined = await meet<Membership>(path, { action: 'join' })
    if (closed) {
      await meet(path, { action: 'leave', id: joined.id, ticket: joined.ticket })
      return
    }
    membership = joined
    await sync(joined)
  }

  async function replace(source: Source, track: MediaStreamTrack | null) {
    const changes = []
    for (const { connection } of peers.values()) {
      for (const transceiver of connection.getTransceivers()) {
        if (transceiver.receiver.track.kind === source) {changes.push(transceiver.sender.replaceTrack(track))}
      }
    }
    await Promise.all(changes)
  }

  async function toggle(source: Source) {
    if (closed || state.busy || !state.ready) {return}
    const current = local.getTracks().find(track => track.kind === source)
    state.busy = source
    state.error = undefined
    show()
    let added: MediaStreamTrack | undefined
    try {
      if (current) {
        current.stop()
        local.removeTrack(current)
        state[source] = false
        await replace(source, null)
      } else {
        const media = await navigator.mediaDevices.getUserMedia(source === 'audio'
          ? { audio: true }
          : { video: { width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 24 } } })
        added = media.getTracks()[0]
        if (closed) {added.stop(); return}
        local.addTrack(added)
        added.onended = () => {
          if (added) {local.removeTrack(added)}
          state[source] = false
          show()
        }
        await replace(source, added)
        state[source] = true
      }
    } catch {
      if (added) {added.stop(); local.removeTrack(added)}
      state.error = (source === 'audio' ? 'Microphone' : 'Camera') + ' unavailable. Check device access and try again.'
    } finally {
      state.busy = undefined
      show()
    }
  }
  timer = window.setTimeout(() => {void join().catch(fail)}, 0)
  return { toggle, leave }
}
