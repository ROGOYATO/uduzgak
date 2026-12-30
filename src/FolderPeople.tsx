import { useState } from 'react'
import { ItemPopover } from './ItemPopover'
import type { PopoverProps } from './ItemPopover'
import type { Folders } from './ItemActions'
import type { WorkspaceState } from './domain/workspace'
import type { PageCommands } from './Pages'
import type { useTeams } from './TeamAccount'
import { fileSize } from './file-store'
import type { LocalFile } from './file-store'
import { planPublication } from './folder-publication'
import { explain, shortcutId } from './team-api'
import { WorkspaceIcon } from './WorkspaceIcon'

interface Props extends PopoverProps {
  state: WorkspaceState
  files: Array<LocalFile>
  teams: ReturnType<typeof useTeams>
  commands: PageCommands
  folders: Folders
  folder?: string
}

export function FolderPeople(props: Props) {
  const { anchor, close, teams, folder, folders } = props
  const [path, setPath] = useState(folder ?? '')
  return <ItemPopover anchor={anchor} close={close} label="Add People" title="Add People">
    <div className="folder-preview">
      {!folder && <label>Folder
        <select value={path} disabled={teams.pending} onChange={event => setPath(event.target.value)}>
          <option value="">Choose a folder</option>
          {Array.from(folders.get(undefined) ?? []).sort().map(name => <option key={name}>{name}</option>)}
        </select>
      </label>}
      {path && <Preview key={path} {...props} path={path} />}
    </div>
  </ItemPopover>
}

function Preview({ state, files, teams, commands, path, close }: Props & { path: string }) {
  const [key] = useState(() => crypto.randomUUID())
  const [error, setError] = useState('')
  let plan: ReturnType<typeof planPublication>
  try {plan = planPublication(state, path, files)}
  catch (error_) {return <p role="alert">{explain(error_)}</p>}
  const username = teams.username
  async function submit() {
    if (!username || teams.pending) {return}
    setError('')
    try {
      const id = await teams.publish(plan, key)
      commands.finishPublication(state, path, plan.localCopy, shortcutId(username, id))
      close()
      window.location.assign('#workspace-team/' + id + '/people')
    } catch (error_) {
      setError(error_ instanceof TypeError || (error_ instanceof Error && error_.name === 'TimeoutError')
        ? 'Connection interrupted. Retry here to resume without creating a second folder.' : explain(error_))
    }
  }
  return <form onSubmit={event => {event.preventDefault(); void submit()}}>
    <p>Upload <strong>/{path}</strong> to the team server. Only @{username} has access until you add someone.</p>
    <div className="publication-tree" aria-label="Upload preview">
      {plan.folders.map((folder, index) => <section key={plan.paths[index]}>
        <strong><WorkspaceIcon name="folder" />{plan.paths[index].slice(path.lastIndexOf('/') + 1)}</strong>
        {folder.items.map((item, i) => item.kind === 'list'
          ? <details key={i}><summary>{item.name} · {item.tasks.length} tasks</summary>
              {item.tasks.map((task, j) => <div key={j}>{task.done ? '✓ ' : '○ '}{task.title}</div>)}
            </details>
          : <div key={i}>{item.name} · {item.kind === 'file' ? fileSize(item.size) : item.kind === 'note' ? 'Note' : 'Document'}</div>)}
      </section>)}
    </div>
    {plan.localCopy && <small>/{plan.localCopy} stays on this device as a separate copy. Existing shortcuts are excluded. Archived items stay local.</small>}
    {plan.folders.some(folder => folder.items.some(item => item.kind === 'list')) &&
      <small>Lists include task titles and completion only. Details and attachments stay local.</small>}
    {error && <p role="alert">{error}</p>}
    <button type="submit" disabled={teams.pending}>{teams.pending ? 'Uploading…' : 'Add People'}</button>
  </form>
}
