import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Icon } from './icons'
import { startMeeting } from './meeting'
import type { MeetingState } from './meeting'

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
  function play() {
    void ref.current?.play().then(() => setBlocked(false), (error: unknown) => {
      // Replacing the stream also interrupts playback. Only a refusal needs a click.
      if (error instanceof DOMException && error.name === 'NotAllowedError') {setBlocked(true)}
    })
  }
  useEffect(() => {
    const element = ref.current
    if (!element) {return}
    element.srcObject = stream
    if (stream.active) {play()}
    stream.addEventListener('addtrack', play)
    return () => {
      stream.removeEventListener('addtrack', play)
      element.srcObject = null
    }
  }, [stream, video, audio])
  return <div className="tile">
    <video ref={ref} playsInline autoPlay muted={local || !audio} aria-label={author} data-local={local} />
    {(!video || state !== 'connected' || blocked) && <div className="avatar">
      <strong aria-hidden="true">{author.slice(0, 1).toUpperCase()}</strong>
      {state !== 'connected' && <span>{state === 'failed' ? 'Could not connect. Leave and join again.' : 'Connecting…'}</span>}
      {blocked && <button type="button" onClick={play}>Play sound and video</button>}
    </div>}
    <span className="tile-name"><Icon name="microphone" off={!audio} />{author}{local && ' (you)'}</span>
  </div>
}

function Meeting({ path, name, me, close }: { path: string; name: string; me: string; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const meeting = useRef<ReturnType<typeof startMeeting>>(null)
  const [state, setState] = useState<MeetingState>()
  const available = window.isSecureContext && typeof RTCPeerConnection !== 'undefined'
  useLayoutEffect(() => {
    dialog.current?.showModal()
    if (!available) {return}
    const call = startMeeting(path, setState)
    meeting.current = call
    window.addEventListener('pagehide', call.leave)
    return () => {
      window.removeEventListener('pagehide', call.leave)
      call.leave()
    }
  }, [path, available])
  const members = state?.members ?? []
  let status = state?.ready ? '' : 'Joining…'
  if (state?.ready && !members.length) {status = 'Nobody else is here yet.'}
  if (!available) {status = 'Calls need HTTPS, or a browser on the computer that runs uduzgak.'}
  if (state?.error) {status = state.error}
  return <dialog className="meeting" aria-label={'Call in ' + name} ref={dialog} onClose={close}>
    <div className="tiles" data-count={members.length + 1}>
      {state?.ready && <>
        <Tile local stream={state.local} audio={state.audio} video={state.video} author={me} />
        {members.map(member => <Tile key={member.id} {...member} />)}
      </>}
    </div>
    <p role={state?.error || !available ? 'alert' : 'status'}>{status}</p>
    <div className="controls">
      {(['audio', 'video'] as const).map(source => {
        const on = !!state?.[source]
        const device = source === 'audio' ? 'Microphone' : 'Camera'
        return <button type="button" key={source} aria-pressed={on} disabled={!state?.ready || !!state.busy} onClick={() => {void meeting.current?.toggle(source)}}>
          <Icon name={source === 'audio' ? 'microphone' : 'camera'} off={!on} />{device} {on ? 'on' : 'off'}
        </button>
      })}
      <button type="button" className="danger" onClick={() => dialog.current?.close()}>Leave</button>
    </div>
  </dialog>
}

export function Meet({ path, name, me, attendance }: { path: string; name: string; me: string; attendance: number }) {
  const [open, setOpen] = useState(false)
  return <div className="toolbar">
    <button type="button" onClick={() => setOpen(true)}><Icon name="camera" />{attendance ? 'Join call' : 'Start call'}</button>
    {attendance > 0 && <span role="status">{attendance} in the call</span>}
    {open && <Meeting path={path} name={name} me={me} close={() => setOpen(false)} />}
  </div>
}
