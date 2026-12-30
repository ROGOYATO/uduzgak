import { useEffect, useRef, useState } from 'react'
import { download, fileSize, listFiles, readFile, removeFile } from './file-store'
import type { LocalFile } from './file-store'
import type { WorkspaceState } from './domain/workspace'
import type { PageCommands } from './Pages'
import type { Folders } from './ItemActions'
import { FolderPicker } from './ItemActions'
import { WorkspaceIcon } from './WorkspaceIcon'

export interface TreeFile extends LocalFile { folder?: string; projectId?: string }
export function useLocalFiles(state: WorkspaceState) {
  const [entries, setEntries] = useState<Array<LocalFile>>([])
  const [selected, select] = useState<TreeFile>()
  const [error, setError] = useState('')
  useEffect(() => {
    if (typeof indexedDB === 'undefined') {return}
    let revision = 0
    function refresh() {
      const version = ++revision
      void listFiles().then(data => {
        if (revision === version) {setEntries(data); setError('')}
      }).catch(() => setError('Could not open local files.'))
    }
    refresh()
    window.addEventListener('local-files-changed', refresh)
    return () => {revision++; window.removeEventListener('local-files-changed', refresh)}
  }, [])
  const places = new Map(state.filePlaces?.map(item => [item.id, item]))
  const files = entries.map(entry => {
    const place = places.get(entry.id)
    return { ...entry, folder: place?.folder, projectId: place?.projectId }
  })
  return { files, selected, select, error }
}

export function FileDialog({ item, state, commands, folders, close }: {
  item: TreeFile; state: WorkspaceState; commands: PageCommands; folders: Folders; close: () => void
}) {
  const [file, setFile] = useState<File>()
  const [project, setProject] = useState(item.projectId ?? '')
  const [error, setError] = useState('')
  const source = state.tasks.find(task => task.attachments?.some(entry => entry.fileId === item.id))
  useEffect(() => {
    let live = true
    void readFile(item.id).then(data => {if (live) {setFile(data)}}).catch(() => setError('File unavailable.'))
    return () => {live = false}
  }, [item.id])
  const dialog = useRef<HTMLDialogElement>(null)
  const [url, setUrl] = useState('')
  const [text, setText] = useState('')
  useEffect(() => {
    dialog.current?.showModal()
    if (!file) {return}
    const target = URL.createObjectURL(file)
    void Promise.resolve(target).then(setUrl)
    if (file.type.startsWith('text/')) {
      void file.slice(0, 65_536).text().then(setText, () => setText('Unable to read text.'))
    }
    return () => URL.revokeObjectURL(target)
  }, [file])
  return <dialog ref={dialog} onClose={close} className="preview" aria-label="File preview">
    <header className="hub-row"><strong className="grow">{item.name} · {fileSize(item.size)}</strong>
      <button type="button" disabled={!file} onClick={() => file && download(file, file.name)}>Download</button>
      <button type="button" aria-label="Close preview" onClick={close}><WorkspaceIcon name="close" /></button></header>
    {file && url && (/^image\/(png|jpeg|gif|webp|avif|bmp)$/.test(file.type) ? <img src={url} alt={file.name} />
      : file.type.startsWith('audio/') ? <audio controls src={url} />
      : file.type.startsWith('video/') ? <video controls src={url} />
      : file.type.startsWith('text/') ? <pre>{text}{file.size > 65_536 && '…'}</pre>
      : <p>Download this file to open it on your device.</p>)}
    {error && <p role="alert">{error}</p>}
    <form className="hub-row file-location" onSubmit={event => {
      event.preventDefault()
      const path = String(new FormData(event.currentTarget).get('folder') ?? '')
      try {commands.movePage('file', item.id, path || undefined, project || undefined); close()}
      catch {setError('Could not save file location.')}
    }}>
      <label>Location<select value={project} onChange={event => setProject(event.target.value)}>
        <option value="">/</option>
        {state.projects.filter(entry => !entry.archivedAt).map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
      </select></label>
      <FolderPicker key={project} folders={folders} projectId={project || undefined}
        folder={project === (item.projectId ?? '') ? item.folder : undefined} />
      <button type="submit">Move</button>
      {source ? <small>Attached to {source.title}. Remove the attachment before deleting.</small> :
        <button type="button" className="remove-item" onClick={() => {
          if (window.confirm('Delete “' + item.name + '” from this device?')) {
            void removeFile(item.id).then(() => {commands.movePage('file', item.id); close()})
              .catch(() => setError('Could not remove file.'))
          }
        }}>Delete file</button>}
    </form>
  </dialog>
}
