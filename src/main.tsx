import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { BrowserApp } from './BrowserApp'
import './styles.css'
import './workspace-theme.css'
import './workspace-views.css'
import './task-actions.css'
import './overviews.css'
import './inspector.css'
import './settings-data.css'
import './appearance.css'

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error('Root element was not found')
}

createRoot(rootElement).render(
  <StrictMode>
    <BrowserApp />
  </StrictMode>,
)
