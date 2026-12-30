import { useEffect, useSyncExternalStore } from 'react'
import { BrowserApp } from './BrowserApp'
import type { WorkspaceDatabase } from './persistence/workspace-database'

function SaveNotice({ database }: { database: WorkspaceDatabase }) {
  const status = useSyncExternalStore(database.subscribe, database.status)
  useEffect(() => {
    if (status === 'saved') {return}
    const warn = (event: BeforeUnloadEvent) => {event.preventDefault()}
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [status])

  if (status === 'saved') {return null}
  if (status === 'saving') {return <span className="save-progress" role="status">Saving…</span>}
  return (
    <div className="save-notice" role="alert">
      {status === 'conflict' ? (
        <span>Another tab changed your local data. Export your unsaved changes in Data &amp; sync before reloading.</span>
      ) : (
        <>
          <span>{status === 'full' && 'Browser storage is full. '}Changes are only in this tab. Retry saving or export a backup before closing.</span>
          <button type="button" onClick={database.retry}>Retry saving</button>
        </>
      )}
    </div>
  )
}

export function DeviceWorkspace({ database }: { database: WorkspaceDatabase }) {
  return (
    <>
      <BrowserApp storage={database} database={database} />
      <SaveNotice database={database} />
    </>
  )
}
