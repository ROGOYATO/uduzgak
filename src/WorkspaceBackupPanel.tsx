import { useRef, useState } from 'react'
import type { BackupFileReader } from './browser/backup-file'
import type { WorkspaceState } from './domain/workspace'
import { parseWorkspaceBackup } from './persistence/workspace-backup'
import { WorkspaceDataToolbar } from './WorkspaceDataToolbar'

const fields = ['Projects', 'Lists', 'Tasks', 'Goals', 'Rules', 'Templates'] as const

function counts(workspace: WorkspaceState) {
  return {
    Projects: workspace.projects.length,
    Lists: workspace.lists?.length ?? 0,
    Tasks: workspace.tasks.length,
    Goals: workspace.goals?.length ?? 0,
    Rules: workspace.automations?.length ?? 0,
    Templates: (workspace.projectTemplates?.length ?? 0) + (workspace.taskTemplates?.length ?? 0),
  }
}

interface Preview {
  name: string
  contents: string
  exportedAt: string
  totals: ReturnType<typeof counts>
}

interface BackupPanelProps {
  workspace: WorkspaceState
  read: BackupFileReader
  onReplace: (contents: string) => void
  onExport: () => void
}

export function WorkspaceBackupPanel({ workspace, read, onReplace, onExport }: BackupPanelProps) {
  const [preview, setPreview] = useState<Preview>()
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const request = useRef(0)

  async function inspect(file: File) {
    const revision = ++request.current
    setPreview(undefined)
    setError(null)
    setMessage('Reading backup…')
    try {
      const contents = await read(file)
      if (revision !== request.current) {return}
      const backup = parseWorkspaceBackup(contents)
      setPreview({ name: file.name, exportedAt: backup.exportedAt, totals: counts(backup.workspace), contents })
      setMessage('')
    } catch {
      if (revision !== request.current) {return}
      setMessage('')
      setError('Backup could not be imported.')
    }
  }

  function finish(status: string) {
    setPreview(undefined)
    setError(null)
    setMessage(status)
    document.getElementById('backup-import-file')?.focus()
  }

  function replace() {
    if (!preview) {return}
    try {
      onReplace(preview.contents)
      finish('Backup imported. Open Tasks to review the workspace.')
    } catch {
      setError('Backup could not be imported.')
    }
  }

  const current = counts(workspace)
  return (
    <WorkspaceDataToolbar onExport={onExport} onImport={file => void inspect(file)} error={error}>
      {message && <p role="status">{message}</p>}
      {preview && (
        <div className="backup-preview" role="region" aria-label="Review backup"
          onKeyDown={event => {
            if (event.key === 'Escape') {finish('Import cancelled.')}
          }}>
          <h3>Review backup</h3>
          <strong>{preview.name}</strong>
          <p>Exported <time dateTime={preview.exportedAt}>{new Date(preview.exportedAt).toLocaleString()}</time></p>
          <table>
            <thead><tr><th scope="col">Type</th><th scope="col">Current</th><th scope="col">Backup</th></tr></thead>
            <tbody>
              {fields.map(label => (
                <tr key={label}><th scope="row">{label}</th><td>{current[label]}</td><td>{preview.totals[label]}</td></tr>
              ))}
            </tbody>
          </table>
          <p>Counts include archived items. This replaces the entire workspace and view preferences in this browser. Export your current backup first to keep a separate copy.</p>
          <div>
            <button type="button" autoFocus onClick={() => finish('Import cancelled.')}>Cancel import</button>
            <button type="button" className="replace-workspace" onClick={replace}>Replace workspace</button>
          </div>
        </div>
      )}
    </WorkspaceDataToolbar>
  )
}
