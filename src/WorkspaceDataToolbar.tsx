import { WorkspaceIcon } from './WorkspaceIcon'

export interface WorkspaceDataToolbarProps {
  onExport: () => void
  onImport: (file: File) => void
  error: string | null
}

export function WorkspaceDataToolbar({ onExport, onImport, error }: WorkspaceDataToolbarProps) {
  return (
    <section aria-label="Workspace data" className="workspace-data-toolbar">
      <h2><WorkspaceIcon name="download" />Backups</h2>
      <p>Export your workspace and view preferences as JSON. Importing a backup replaces the current workspace.</p>
      <div className="workspace-data-toolbar-actions">
        <button type="button" onClick={onExport}>Export backup</button>
        <label htmlFor="backup-import-file" className="import-backup"><WorkspaceIcon name="upload" />Import backup</label>
        <input
          className="sr" id="backup-import-file"
          type="file"
          accept=".json,application/json"
          onChange={event => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (file) {onImport(file)}
          }}
        />
      </div>
      {error ? <p role="alert">{error}</p> : null}
    </section>
  )
}
