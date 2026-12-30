import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { WorkspaceIcon } from './WorkspaceIcon'
import { startMeeting } from './meet-session'
import type { MeetingState } from './meet-session'
import type { Session } from './team-api'
import './meet.css'

function Tile({ stream, author, audio, video, local = false, state = 'connected' }: {
  stream: MediaStream
  author: string
  audio: boolean
  video: boolean
  local?: boolean
  state?: RTCPeerConnectionState
}) {
  const ref = useRef<HTMLVideoElement>(null)
  const [blocked, setBlocked] = useState(false)
  useEffect(() => {
    const element = ref.current
    if (!element) {return}
    element.srcObject = stream
    function play() {
      if (element && stream.active) {
        void element.play().then(() => setBlocked(false), () => setBlocked(true))
      }
    }
    play()
    stream.addEventListener('addtrack', play)
    return () => {
      stream.removeEventListener('addtrack', play)
      element.srcObject = null
    }
  }, [stream, video, audio])
  const connected = state === 'connected'
  return <div className="meet-tile" data-local={local} data-state={state}>
    <video ref={ref} playsInline autoPlay muted={local || !audio} aria-label={author} />
    {(!video || !connected || blocked) && <div className="meet-avatar">
      <strong>{author.slice(0, 1).toUpperCase()}</strong>
      {!connected && <span>{state === 'failed' ? 'Connection failed. Try rejoining.' : 'Connecting…'}</span>}
      {blocked && <button type="button" onClick={() => {
        void ref.current?.play().then(() => setBlocked(false), () => setBlocked(true))
      }}>Play media</button>}
    </div>}
    <div className="meet-name">
      <WorkspaceIcon name={audio ? 'microphone' : 'muted'} />
      <span>{author}{local && ' (you)'}</span>
    </div>
  </div>
}

interface MeetProps { session: Session; channel: string; name: string }

function Meeting({ session, channel, name, close }: MeetProps & { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const meeting = useRef<ReturnType<typeof startMeeting> | null>(null)
  const [state, setState] = useState<MeetingState>()
  const available = window.isSecureContext && typeof RTCPeerConnection !== 'undefined' && !!navigator.mediaDevices
  useLayoutEffect(() => {
    dialog.current?.showModal()
    if (!available) {return}
    const call = startMeeting(session, channel, setState)
    meeting.current = call
    function exit() {
      call.leave()
      dialog.current?.close()
    }
    window.addEventListener('pagehide', exit)
    return () => {
      window.removeEventListener('pagehide', exit)
      call.leave()
    }
  }, [session, channel, available])
  const members = state?.members ?? []
  const count = members.length + 1
  function status() {
    if (state?.error) {return state.error}
    if (!members.length) {return 'Waiting for others to join from ' + name}
    if (members.some(member => member.state === 'failed')) {return 'Check your network or ask the host to configure a TURN relay.'}
    if (members.some(member => member.state !== 'connected')) {return 'Connecting participants…'}
    return 'Connected to ' + name
  }
  return <dialog className="meet-window" aria-label="Meet" ref={dialog} onClose={close}>
    <div className="meet-heading">
      <WorkspaceIcon name="video" />
      <h2>Meet</h2>
      <span>{session.name} / {name}</span>
      {state?.ready && <small><WorkspaceIcon name="people" />{count}</small>}
    </div>
    <div className="meet-grid" data-count={count}>
      {!available ? <p role="alert">Meet requires HTTPS or localhost and a browser with camera and microphone support.</p>
        : !state?.ready ? <p role="status">{state?.error ?? 'Joining Meet…'}</p>
          : <>
            <Tile local stream={state.local} audio={state.audio} video={state.video} author={session.author} />
            {state.members.map(member => <Tile key={member.id} {...member} />)}
          </>}
    </div>
    {state?.ready && <p role={state.error ? 'alert' : 'status'}>
      {status()}
    </p>}
    <div className="meet-controls">
      <button type="button" disabled={!state?.ready || !!state.busy} aria-pressed={!!state?.audio}
        title={state?.audio ? 'Mute microphone' : 'Turn on microphone'} aria-label="Microphone"
        onClick={() => void meeting.current?.toggle('audio')}>
        <WorkspaceIcon name={state?.audio ? 'microphone' : 'muted'} />{state?.audio ? 'Mute' : 'Unmute'}
      </button>
      <button type="button" disabled={!state?.ready || !!state.busy} aria-pressed={!!state?.video}
        title={state?.video ? 'Turn off camera' : 'Turn on camera'} aria-label="Camera"
        onClick={() => void meeting.current?.toggle('video')}>
        <WorkspaceIcon name={state?.video ? 'video' : 'cameraOff'} />{state?.video ? 'Stop video' : 'Start video'}
      </button>
      <button className="meet-leave" type="button" onClick={close}><WorkspaceIcon name="leave" />Leave</button>
    </div>
  </dialog>
}

export function Meet({ session, channel, name, attendance }: MeetProps & { attendance: number }) {
  const [open, setOpen] = useState(false)
  return <>
    <button type="button" className="primary" aria-haspopup="dialog" title="Open Meet with camera and microphone off"
      onClick={() => setOpen(true)}>
      <WorkspaceIcon name="video" />Meet{attendance > 0 && <span className="meet-count">{attendance}</span>}
    </button>
    {open && <Meeting session={session} channel={channel} name={name} close={() => setOpen(false)} />}
  </>
}
