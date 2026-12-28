import { useEffect, useRef, useState } from 'react'
import { addFile, download, fileSize, listFiles, readFile, removeFile } from './file-store'
import type { LocalFile } from './file-store'
import type { Task } from './domain/task'
import { WorkspaceIcon } from './WorkspaceIcon'
import { useFragment } from './WorkspaceSectionNavigation'

function Preview({ file, close }: { file: File; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [url, setUrl] = useState('')
  const [text, setText] = useState('')
  useEffect(() => {
    const target = URL.createObjectURL(file)
    dialog.current?.showModal()
    void Promise.resolve(target).then(setUrl)
    if (file.type.startsWith('text/')) {
      void file.slice(0, 65_536).text().then(setText, () => setText('Unable to read text.'))
    }
    return () => URL.revokeObjectURL(target)
  }, [file])
  return <dialog ref={dialog} onClose={close} className="preview" aria-label="File preview">
    <header className="hub-row"><strong className="grow">{file.name}</strong>
      <button type="button" onClick={() => download(file, file.name)}>Download</button>
      <button type="button" aria-label="Close preview" onClick={close}><WorkspaceIcon name="close" /></button></header>
    {url && (/^image\/(png|jpeg|gif|webp|avif|bmp)$/.test(file.type) ? <img src={url} alt={file.name} />
      : file.type.startsWith('audio/') ? <audio controls src={url} />
      : file.type.startsWith('video/') ? <video controls src={url} />
      : file.type.startsWith('text/') ? <pre>{text}{file.size > 65_536 && '…'}</pre>
      : <p>Download this file to open it on your device.</p>)}
  </dialog>
}

export function Files({ tasks }: { tasks: Array<Task> }) {
  const active = useFragment() === 'workspace-files'
  const [files, setFiles] = useState<Array<LocalFile>>([])
  const [preview, show] = useState<File>()
  const [query, search] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!active) {return}
    let live = true
    void listFiles().then(entries => {if (live) {setFiles(entries)}}, () => setError('Could not open local files.'))
    return () => {live = false}
  }, [active])
  if (!active) {return null}
  const sources = new Map<string, string>()
  for (const task of tasks) {
    for (const entry of task.attachments ?? []) {
      if (entry.fileId) {sources.set(entry.fileId, task.title)}
    }
  }
  async function update(action: () => Promise<void>) {
    if (busy) {return}
    setBusy(true)
    setError('')
    try {await action()} catch {setError('Could not complete the file operation. Check storage space and try again.')}
    try {setFiles(await listFiles())} catch {setError('Could not load files.')}
    setBusy(false)
  }
  function upload(batch: FileList) {
    const chosen = Array.from(batch)
    void update(async () => {for (const file of chosen) {await addFile(file)}})
  }
  const matches = files.filter(file => (file.name + ' ' + (sources.get(file.id) ?? '')).toLowerCase().includes(query.trim().toLowerCase()))
  return <main id="workspace-files" aria-label="Files" tabIndex={-1} className="hub"
    onDragOver={event => event.preventDefault()} onDrop={event => {event.preventDefault(); upload(event.dataTransfer.files)}}>
    <div className="hub-inner">
      <header><h2>Files</h2><button type="button" className="primary" disabled={busy} onClick={() => input.current?.click()}>
        <WorkspaceIcon name="upload" />{busy ? 'Saving…' : 'Upload files'}</button>
        <input hidden type="file" multiple ref={input} aria-label="Choose local files"
          onChange={event => {if (event.target.files) {upload(event.target.files)} event.target.value = ''}} />
      </header>
      <p>Drop files here to keep them in this browser. JSON backups exclude file contents. Share a copy in <a href="#workspace-team">Team</a>.</p>
      <div className="hub-row"><h3>{files.length} local files · {fileSize(files.reduce((total, file) => total + file.size, 0))}</h3>
        <input aria-label="Search files" placeholder="Search files or tasks" type="search" value={query} onChange={event => search(event.target.value)} />
      </div>
      {error && <p role="alert">{error}</p>}
      <ul className="hub-list">{matches.map(file => <li key={file.id}>
        <WorkspaceIcon name="clip" /><div className="grow">
          <button type="button" className="link" onClick={() => void readFile(file.id).then(show, () => setError('File unavailable.'))}>{file.name}</button>
          <small>{sources.get(file.id) ?? 'Local file'} · {fileSize(file.size)} · {new Date(file.added).toLocaleDateString()}</small>
        </div>
        <button type="button" aria-label={'Download ' + file.name} title="Download" onClick={() => void readFile(file.id).then(blob => download(blob, file.name), () => setError('File unavailable.'))}><WorkspaceIcon name="download" /></button>
        <button type="button" aria-label={'Delete ' + file.name} disabled={busy || sources.has(file.id)} title={sources.has(file.id) ? 'Remove the task attachment first' : 'Delete file'}
          onClick={() => {if (window.confirm('Delete “' + file.name + '” from this device?')) {void update(async () => {await removeFile(file.id)})}}}><WorkspaceIcon name="trash" /></button>
      </li>)}</ul>
      {!matches.length && <p className="empty-hub">{query ? 'No matching files.' : 'Drop files here or attach them to a task.'}</p>}
      {preview && <Preview file={preview} close={() => show(undefined)} />}
    </div>
  </main>
}
