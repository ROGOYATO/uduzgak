import type { WorkspaceDatabase } from './persistence/workspace-database'
import { LocalRecovery } from './LocalRecovery'
import { WorkspaceIcon } from './WorkspaceIcon'
import { useRef, useState, useSyncExternalStore } from 'react'

import { createWorkspaceCommands } from './application/workspace-commands'

import type { WorkspaceRuntime } from './application/workspace-commands'

import { createWorkspaceStore } from './application/workspace-store'
import { createDefaultViewPreferences, updateViewPreferences } from './domain/view-preferences'

import type { ViewPreferences } from './domain/view-preferences'

import {
  loadViewPreferences,
  saveViewPreferences,
} from './persistence/view-preferences-storage'
import { saveWorkspace } from './persistence/workspace-storage'

import type { KeyValueStore } from './persistence/workspace-storage'

import {
  createWorkspaceBackupDocument,
  createWorkspaceBackupFilename,
  importWorkspaceBackup,
  serializeWorkspaceBackup,
} from './persistence/workspace-backup'
import { downloadBackupText } from './browser/backup-download'

import type { BackupDownloadHandler } from './browser/backup-download'

import { readBackupFileText } from './browser/backup-file'

import type { BackupFileReader } from './browser/backup-file'

import { emptyWorkspace } from './domain/workspace'
import { WorkspaceRoot } from './WorkspaceRoot'
import { WorkspaceDataToolbar } from './WorkspaceDataToolbar'
import { StorageConnectionPanel } from './StorageConnectionPanel'
import { checkSelfHostedServer } from './persistence/self-hosted-connection'
import { ManualRoomSyncPanel } from './ManualRoomSyncPanel'
import { createIndexedDbOutboxBackend } from './persistence/indexeddb-outbox'
import { createDurableChangeOutbox } from './persistence/durable-change-outbox'
import { inspectEncryptedRoomOutbox } from './sync/inspect-encrypted-room-outbox'
import { createEncryptedInbox } from './persistence/encrypted-inbox'
import { ManualRoomTaskStaging } from './ManualRoomTaskStaging'
import { ManualEncryptedUploadPanel } from './ManualEncryptedUploadPanel'

import type { ManualEncryptedUploadSettings } from './ManualEncryptedUploadPanel'

import { flushEncryptedOutbox } from './persistence/flush-encrypted-outbox'
import { createIndexedDbRoomClockReservation } from './persistence/indexeddb-room-clock'
import { stageSelectedTaskFields } from './sync/stage-selected-task-fields'
import type { Task } from './domain/task'
import type { ShareableTaskField } from './sync/stage-task-fields'

import type { OptionalRoomTransport } from './persistence/optional-room-transport'

export interface BrowserAppProps {
  storage: KeyValueStore
  database?: WorkspaceDatabase
  runtime?: WorkspaceRuntime
  backupDownload?: BackupDownloadHandler
  backupRead?: BackupFileReader
  inspectEncryptedQueue?: (room: string) => Promise<{ pending: number }>
  uploadEncryptedQueue?: (settings: ManualEncryptedUploadSettings) => Promise<{ uploaded: number; remaining: number }>
  stageEncryptedTask?: (
    settings: { room: string; secret: string },
    task: Task,
    fields: ReadonlyArray<ShareableTaskField>,
  ) => Promise<ReadonlyArray<string>>
}

const subscribeEmpty = () => () => undefined
const getEmptyWorkspace = () => emptyWorkspace

const defaultRuntime: WorkspaceRuntime = {
  nextId: () => globalThis.crypto.randomUUID(),
  now: () => new Date().toISOString(),
}

const defaultBackupDownload: BackupDownloadHandler = (file) => {
  downloadBackupText(file)
}

const defaultBackupRead: BackupFileReader = (file) => readBackupFileText(file)

function persistViewPreferences(
  storage: KeyValueStore,
  preferences: ViewPreferences,
): void {
  try {
    saveViewPreferences(storage, preferences)
  } catch {
    // View preferences are non-critical. Keep the current UI usable.
  }
}

function createBrowserApplication(
  storage: KeyValueStore,
  runtime: WorkspaceRuntime,
) {
  try {
    const store = createWorkspaceStore(storage)
    const commands = createWorkspaceCommands(store, runtime)
    const savedViewPreferences = loadViewPreferences(storage)
    const projectFocusExists =
      savedViewPreferences.projectView === 'all' ||
      store
        .getState()
        .projects.some(
          (project) => project.id === savedViewPreferences.projectView,
        )
    const viewPreferences = projectFocusExists
      ? savedViewPreferences
      : updateViewPreferences(savedViewPreferences, { projectView: 'all' })

    if (viewPreferences !== savedViewPreferences) {
      persistViewPreferences(storage, viewPreferences)
    }

    return { store, commands, viewPreferences, error: null }
  } catch {
    return {
      store: null,
      commands: null,
      viewPreferences: null,
      error: 'Saved workspace could not be loaded.',
    }
  }
}

export function BrowserApp({
  storage,
  database,
  runtime = defaultRuntime,
  backupDownload = defaultBackupDownload,
  backupRead = defaultBackupRead,
  stageEncryptedTask,
  inspectEncryptedQueue,
  uploadEncryptedQueue,
}: BrowserAppProps) {
  const [application, setApplication] = useState(() =>
    createBrowserApplication(storage, runtime),
  )
  const viewPreferencesRef = useRef<ViewPreferences>(
    application.viewPreferences ?? createDefaultViewPreferences(),
  )
  const [applicationRevision, setApplicationRevision] = useState(0)
  const [backupImportError, setBackupImportError] = useState<string | null>(null)
  const [remoteTransport, setRemoteTransport] = useState<OptionalRoomTransport>('durable')

  const workspace = useSyncExternalStore(
    application.store?.subscribe ?? subscribeEmpty,
    application.store?.getState ?? getEmptyWorkspace,
  )

  const recovery = database && (
    <LocalRecovery storage={database} workspace={application.store ? workspace : undefined}
      preferences={viewPreferencesRef} download={backupDownload} />
  )

  if (
    application.error ||
    !application.store ||
    !application.commands ||
    !application.viewPreferences
  ) {
    return (
      <main>
        <h1>uduzgak</h1>
        <p role="alert">{application.error}</p>
        {recovery}
        <button
          type="button"
          onClick={() => {
            saveWorkspace(storage, emptyWorkspace)
            const preferences = createDefaultViewPreferences()
            persistViewPreferences(storage, preferences)
            viewPreferencesRef.current = preferences
            setApplication(createBrowserApplication(storage, runtime))
          }}
        >
          Reset saved workspace
        </button>
      </main>
    )
  }

  return (
    <>
      <WorkspaceRoot
        key={applicationRevision}
        hasDataSettings
        store={application.store}
        commands={application.commands}
        initialViewPreferences={application.viewPreferences}
        onViewPreferencesChange={(preferences) => {
          persistViewPreferences(storage, preferences)
          viewPreferencesRef.current = preferences
        }}
      />
      <div role="main" id="workspace-data-sync" tabIndex={-1} className="workspace-secondary" aria-labelledby="workspace-data-sync-heading">
        <div className="workspace-secondary-heading">
          <h2 id="workspace-data-sync-heading">Data &amp; sync</h2>
          <a href="#workspace-content">Back to tasks</a>
        </div>
        <div className="local-data">
          <WorkspaceDataToolbar
            error={backupImportError}
            onExport={() => {
              const exportedAt = runtime.now()
              const backup = createWorkspaceBackupDocument(
                application.store.getState(),
                viewPreferencesRef.current,
                exportedAt,
              )
              backupDownload({
                filename: createWorkspaceBackupFilename(exportedAt),
                contents: serializeWorkspaceBackup(backup),
              })
            }}
            onImport={file => {
              async function importBackup() {
                try {
                  const contents = await backupRead(file)
                  const imported = importWorkspaceBackup(storage, contents)
                  const nextApplication = createBrowserApplication(storage, runtime)
                  viewPreferencesRef.current =
                    nextApplication.viewPreferences ?? imported.viewPreferences
                  setBackupImportError(null)
                  setApplication(nextApplication)
                  setApplicationRevision(current => current + 1)
                } catch {
                  setBackupImportError('Backup could not be imported.')
                }
              }
              void importBackup()
            }}
          />

          <StorageConnectionPanel onCheck={checkSelfHostedServer} />
          {recovery}
        </div>
        <header className="sharing-heading">
          <h2>Encrypted sharing</h2>
          <p>Optional and manual. Prepare selected task fields locally, then choose when to upload or preview changes.</p>
        </header>
        <details className="sharing-step">
          <summary><WorkspaceIcon name="lock" />Prepare changes<small>On this device</small></summary>
          <ManualRoomTaskStaging
            onInspect={inspectEncryptedQueue ?? (async room => inspectEncryptedRoomOutbox(
              createDurableChangeOutbox(createIndexedDbOutboxBackend()), room,
            ))}
            key={applicationRevision}
            tasks={workspace.tasks}
            onStage={stageEncryptedTask ?? (async (settings, task, fields) => {
              const backend = createIndexedDbOutboxBackend()
              const reserve = createIndexedDbRoomClockReservation()
              return stageSelectedTaskFields(backend, reserve, settings, task, fields)
            })}
          />
        </details>
        <fieldset aria-label="Encrypted remote storage">
          <legend>Encrypted remote storage</legend>
          <label>
            <input type="radio" name="encrypted-transport" checked={remoteTransport === 'durable'}
              onChange={() => setRemoteTransport('durable')} />
            My durable server
          </label>
          <label>
            <input type="radio" name="encrypted-transport" checked={remoteTransport === 'temporary'}
              onChange={() => setRemoteTransport('temporary')} />
            Temporary encrypted relay
          </label>
        </fieldset>
        <details className="sharing-step">
          <summary><WorkspaceIcon name="upload" />Upload changes<small>Send from queue</small></summary>
          <ManualEncryptedUploadPanel onUpload={uploadEncryptedQueue ?? (async settings => {
            const backend = createIndexedDbOutboxBackend()
            const outbox = createDurableChangeOutbox(backend)
            const { createOptionalRoomTransport } = await import('./persistence/optional-room-transport')
            const client = createOptionalRoomTransport(remoteTransport, settings.serverUrl, settings.token)
            return flushEncryptedOutbox(outbox, client, settings.room)
          })} />
        </details>
        <details className="sharing-step">
          <summary><WorkspaceIcon name="download" />Preview changes<small>Read only</small></summary>
          <ManualRoomSyncPanel key={`${applicationRevision}:${remoteTransport}`} onPreview={async ({ serverUrl, room, secret, token }) => {
            const backend = createIndexedDbOutboxBackend()
            const inbox = createEncryptedInbox(backend)
            const { createOptionalRoomTransport } = await import('./persistence/optional-room-transport')
            const client = createOptionalRoomTransport(remoteTransport, serverUrl, token)
            const { previewRemoteRoom } = await import('./sync/manual-room-preview')
            return previewRemoteRoom(inbox, backend, client, room, secret, application.store.getState().tasks)
          }} />
        </details>
      </div>
    </>
  )
}
