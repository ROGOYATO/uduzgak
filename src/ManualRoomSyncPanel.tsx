import { useRef, useState } from 'react'
import { normalizeSelfHostedUrl } from './persistence/self-hosted-connection'
import type { PreviewedTaskChange } from './sync/task-change-preview'

export interface ManualRoomPreviewSettings {
  serverUrl: string
  room: string
  secret: string
  token: string
}

export interface ManualRoomSyncPanelProps {
  onPreview: (settings: ManualRoomPreviewSettings) => Promise<Array<PreviewedTaskChange>>
}

export function ManualRoomSyncPanel({ onPreview }: ManualRoomSyncPanelProps) {
  const [settings, setSettings] = useState<ManualRoomPreviewSettings>({
    serverUrl: '', room: '', secret: '', token: '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [changes, setChanges] = useState<Array<PreviewedTaskChange> | null>(null)
  const revision = useRef(0)
  const { serverUrl, room, secret, token } = settings
  let origin: string | undefined
  try {
    origin = normalizeSelfHostedUrl(serverUrl)
  } catch {
    // Incomplete or unsafe URL: keep the submit control disabled.
  }
  const canPreview = origin !== undefined && /^[a-f0-9]{64}$/.test(room) &&
    /^[a-f0-9]{64}$/.test(secret) && !!token.trim()

  function update(field: keyof ManualRoomPreviewSettings, value: string) {
    revision.current += 1
    setSettings(previous => ({ ...previous, [field]: value }))
    setError(false)
    setChanges(null)
  }

  async function preview() {
    if (!canPreview || busy || origin === undefined) {return}
    const request = ++revision.current
    setBusy(true)
    setError(false)
    setChanges(null)
    try {
      const result = await onPreview({ ...settings, serverUrl: origin })
      if (request === revision.current) {setChanges(result)}
    } catch {
      if (request === revision.current) {setError(true)}
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Encrypted room preview" className="manual-room-sync-panel">
      <h2 className="sr">Encrypted room preview</h2>
      <p>Manual, preview only. No changes are applied to your Workspace.</p>
      <form onSubmit={event => {
        event.preventDefault()
        void preview()
      }}>
        <label htmlFor="manual-sync-url">Server URL</label>
        <input id="manual-sync-url" type="url" value={serverUrl}
          onChange={event => update('serverUrl', event.target.value)}
          placeholder="https://sync.example.org" aria-describedby="manual-sync-url-help" />
        <small id="manual-sync-url-help">Use HTTPS, or HTTP on localhost for development.</small>
        <label htmlFor="manual-sync-room">Room ID</label>
        <input id="manual-sync-room" value={room} autoComplete="off"
          onChange={event => update('room', event.target.value)} />
        <label htmlFor="manual-sync-secret">Room encryption key</label>
        <input id="manual-sync-secret" type="password" value={secret} autoComplete="off"
          onChange={event => update('secret', event.target.value)} />
        <label htmlFor="manual-sync-token">Room access token</label>
        <input id="manual-sync-token" type="password" value={token} autoComplete="off"
          onChange={event => update('token', event.target.value)} />
        <button type="submit" disabled={!canPreview || busy}>Preview encrypted changes</button>
      </form>
      {busy && <p role="status">Retrieving encrypted changes…</p>}
      {error && <p role="alert">Could not retrieve or verify encrypted room changes. Check the server, room ID, key and token, then try again.</p>}
      {changes && (
        <div role="region" aria-label="Proposed remote Task changes">
          {changes.length === 0 ? <p>No supported remote Task changes.</p> : (
            <ul>{changes.map(change => (
              <li key={`${change.taskId}:${change.field}`}>
                {change.taskId}, {change.field}: {change.before} → {change.after}
              </li>
            ))}</ul>
          )}
        </div>
      )}
    </section>
  )
}
