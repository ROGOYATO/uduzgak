import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { DeviceWorkspace } from './DeviceWorkspace'
import { openWorkspaceDatabase } from './persistence/workspace-database'
import './styles.css'
import './workspace-theme.css'
import './workspace-views.css'
import './task-actions.css'
import './inspector.css'
import './settings-data.css'
import './appearance.css'
import './collaboration.css'

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error('Root element was not found')
}

const root = createRoot(rootElement)
root.render(<main role="status">Opening workspace…</main>)
try {
  const database = await openWorkspaceDatabase()
  root.render(<StrictMode><DeviceWorkspace database={database} /></StrictMode>)
} catch {
  root.render(
    <main>
      <h1>uduzgak</h1>
      <p role="alert">Could not open browser storage. Allow site storage and close other workspace tabs, then retry.</p>
      <button type="button" onClick={() => location.reload()}>Retry</button>
    </main>,
  )
}
