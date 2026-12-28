import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { RefObject } from 'react'
import type { BackupDownloadHandler } from './browser/backup-download'
import type { ViewPreferences } from './domain/view-preferences'
import type { WorkspaceState } from './domain/workspace'
import { copyLimit, readRecoveryCopy, recoveryCopies } from './persistence/recovery-copies'
import type { RecoveryState } from './persistence/recovery-copies'
import { createWorkspaceBackupDocument, createWorkspaceBackupFilename } from './persistence/workspace-backup'
import { savedWorkspaceBytes } from './persistence/workspace-storage'
import type { WorkspaceDatabase } from './persistence/workspace-database'
import { WorkspaceIcon } from './WorkspaceIcon'

interface RecoveryProps {
  storage: WorkspaceDatabase
  workspace?: WorkspaceState
  preferences: RefObject<ViewPreferences>
  download: BackupDownloadHandler
}

function size(bytes: number) {
  if (bytes < 1024) {return `${bytes} B`}
  return bytes < 1024 ** 2 ? `${(bytes / 1024).toFixed(1)} KiB` : `${(bytes / 1024 ** 2).toFixed(1)} MiB`
}

export function LocalRecovery({ storage, workspace, preferences, download }: RecoveryProps) {
  const status = useSyncExternalStore(storage.subscribe, storage.status)
  const [history, setHistory] = useState<RecoveryState>()
  const [bytes, setBytes] = useState<number>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const lastSaved = useRef(workspace)

  useEffect(() => {
    let active = true
    recoveryCopies({ type: 'read' }).then(
      state => {if (active) {setHistory(state)}},
      () => {if (active) {setError('Local recovery is unavailable in this browser.')}},
    )
    return () => {active = false}
  }, [])

  useEffect(() => {
    if (status !== 'saved') {return}
    const timer = setTimeout(() => {
      try {setBytes(savedWorkspaceBytes(storage))}
      catch {setBytes(undefined)}
    }, 300)
    return () => clearTimeout(timer)
  }, [status, storage])

  const update = useCallback(async (type: 'save' | 'enable' | 'disable' | 'clear') => {
    setBusy(true)
    setConfirmClear(false)
    try {
      if (type === 'enable' || type === 'save') {
        if (!workspace) {return}
        const backup = createWorkspaceBackupDocument(workspace, preferences.current, new Date().toISOString())
        setHistory(await recoveryCopies({ type, contents: JSON.stringify(backup) }))
        lastSaved.current = workspace
      } else {
        setHistory(await recoveryCopies({ type }))
      }
      setError('')
    } catch {
      setError('Could not update recovery copies. Export a backup to keep a separate copy.')
    } finally {
      setBusy(false)
    }
  }, [workspace, preferences])

  useEffect(() => {
    if (status !== 'saved' || !workspace || !history?.enabled || lastSaved.current === workspace) {return}
    const timer = setTimeout(() => {
      void update('save')
    }, 1500)
    return () => clearTimeout(timer)
  }, [status, workspace, history?.enabled, update])

  async function downloadCopy(id: string) {
    try {
      const { contents, exportedAt } = await readRecoveryCopy(id)
      download({ filename: createWorkspaceBackupFilename(exportedAt), contents })
      setError('')
    } catch {
      setError('Could not read this copy. Try another recovery point.')
    }
  }

  const copies = history?.copies ?? []
  return (
    <section className="local-recovery" aria-label="Local recovery">
      <div className="recovery-heading">
        <h2><WorkspaceIcon name="history" />Local recovery</h2>
        {workspace && <label><input type="checkbox" checked={history?.enabled ?? false} disabled={!history || busy || status !== 'saved'}
          onChange={event => void update(event.target.checked ? 'enable' : 'disable')} />Automatic backups</label>}
      </div>
      <p>Keep the latest {copyLimit} copies after edits in this browser. Copies are unencrypted and clearing site data removes them.</p>
      <div className="recovery-stats">
        <span>Saved workspace <strong>{bytes === undefined ? 'Unavailable' : size(bytes)}</strong></span>
        {history && <span>Recovery copies <strong>{copies.length} / {copyLimit} · {size(copies.reduce((total, copy) => total + copy.bytes, 0))}</strong></span>}
      </div>
      {copies.length > 0 && <>
        <p>Download a copy, then select Import backup to review and restore it.</p>
        <ul>
          {copies.map(copy => (
            <li key={copy.id}>
              <time dateTime={copy.exportedAt}>{new Date(copy.exportedAt).toLocaleString()}</time>
              <span>{size(copy.bytes)}</span>
              <button type="button" onClick={() => void downloadCopy(copy.id)}>
                <WorkspaceIcon name="download" />Download<span className="sr"> {copy.exportedAt}</span>
              </button>
            </li>
          ))}
        </ul>
        {workspace && (confirmClear ? (
          <div className="recovery-confirm">
            <span>Delete all local recovery copies?</span>
            <button type="button" onClick={() => setConfirmClear(false)}>Cancel</button>
            <button type="button" disabled={busy} onClick={() => void update('clear')}>Delete copies</button>
          </div>
        ) : <button type="button" disabled={busy} onClick={() => setConfirmClear(true)}>Clear copies</button>)}
      </>}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
