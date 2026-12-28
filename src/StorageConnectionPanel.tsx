import { useState } from 'react'

export interface StorageConnectionPanelProps {
  onCheck: (url: string, token: string) => Promise<{ storage: string }>
}

export function StorageConnectionPanel({ onCheck }: StorageConnectionPanelProps) {
  const [open, setOpen] = useState(false)
  return (
    <div className="storage-connection-panel">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Close server check' : 'Check server'}
      </button>
      {open && <ServerCheck onCheck={onCheck} />}
    </div>
  )
}

function ServerCheck({ onCheck }: StorageConnectionPanelProps) {
  const [status, setStatus] = useState('')
  const [checking, setChecking] = useState(false)
  const [url, setUrl] = useState('')
  const [token, setToken] = useState('')
  return (
    <form className="storage-connection-details" onSubmit={event => {
      event.preventDefault()
      if (checking || !url.trim() || !token.trim()) {return}
      setChecking(true)
      setStatus('')
      void onCheck(url, token)
        .then(result => setStatus(`Connected to ${result.storage} API. Synchronization is not enabled.`))
        .catch(() => setStatus('Connection failed. Check server URL and access permissions.'))
        .finally(() => setChecking(false))
    }}>
      <p>Connection test only. Your workspace stays on this device.</p>
      <label htmlFor="storage-server-url">Server URL</label>
      <input id="storage-server-url" type="url" value={url} placeholder="https://sync.example.org"
        disabled={checking} onChange={event => {setUrl(event.target.value); setStatus('')}} />
      <label htmlFor="storage-access-token">Access token</label>
      <input id="storage-access-token" type="password" autoComplete="off" value={token}
        disabled={checking} onChange={event => {setToken(event.target.value); setStatus('')}} />
      <button type="submit" disabled={checking || !url.trim() || !token.trim()}>Test connection</button>
      {status && <p role="status">{status}</p>}
    </form>
  )
}
