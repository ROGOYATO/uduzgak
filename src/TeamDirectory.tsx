import { useEffect, useState } from 'react'
import { ItemPopover } from './ItemPopover'
import type { PopoverProps } from './ItemPopover'
import type { useTeams } from './TeamAccount'
import type { PageCommands } from './Pages'
import { Actions } from './ItemActions'
import type { Organize } from './ItemActions'
import { WorkspaceIcon } from './WorkspaceIcon'
import { explain, request, shortcutId } from './team-api'
import type { Session } from './team-api'

export const teamTools = [
  ['chat', 'Chat', 'chat'],
  ['tasks', 'Tasks', 'list'],
  ['files', 'Files', 'clip'],
  ['people', 'People', 'people'],
] as const

export function TeamBranch({ teams, ancestors, places, team, folder, active, expanded, organize }: {
  teams: Array<Session>
  ancestors: ReadonlySet<string>
  places: ReadonlyMap<string, string | undefined>
  team: Session
  folder?: string
  active: string
  expanded?: boolean
  organize?: Organize
}) {
  const base = 'workspace-team/' + team.id + '/'
  const current = ancestors.has(team.id)
  return <div className="tree-node team-branch">
    <a className="workspace-project-choice" href={'#' + base} title={team.name}
      aria-current={active === base ? 'page' : undefined}>
      <WorkspaceIcon name="teamFolder" /><span>{team.name}</span>
    </a>
    {!team.demo && <Actions item={{ kind: 'team', id: team.id, placeId: shortcutId(team.author, team.id), name: team.name, folder }} organize={organize} />}
    <details open={expanded || current || undefined}>
      <summary aria-label={'Items in ' + team.name}><WorkspaceIcon name="chevron" /></summary>
      <div className="page-tree">
        {teams.filter(child => child.parent === team.id && !places.has(child.id)).map(child =>
          <TeamBranch key={child.id} team={child} teams={teams} ancestors={ancestors} places={places}
            active={active} expanded={expanded} organize={organize} />)}
        {teamTools.map(([view, label, icon]) => <div className="item-row" key={view}>
          <a href={'#' + base + view} aria-current={active === base + view ? 'page' : undefined}>
            <WorkspaceIcon name={icon} /><span>{label}</span>
          </a>
        </div>)}
      </div>
    </details>
  </div>
}

export function SharedFolderForm({ teams, parent, folder, commands, anchor, close }: PopoverProps & {
  teams: ReturnType<typeof useTeams>
  commands: PageCommands
  parent?: string
  folder?: string
}) {
  const [error, setError] = useState('')
  const parentName = teams.sessions.find(team => team.id === parent)?.name
  return <ItemPopover title="New shared folder" label="New shared folder" anchor={anchor} close={close}>
    {teams.username ? <form onSubmit={event => {
      event.preventDefault()
      const name = String(new FormData(event.currentTarget).get('name')).trim()
      if (!name || teams.pending) {return}
      setError('')
      void teams.change('create', { name, parent: parent ?? '' }).then(id => {
        if (id && folder && teams.username) {commands.movePage('team', shortcutId(teams.username, id), folder)}
        close()
      }).catch((error_: unknown) => setError(explain(error_)))
    }}>
      <input name="name" placeholder="Folder name" autoComplete="off" aria-label="Folder name" required maxLength={80} />
      <p>{parentName ? 'Everyone in ' + parentName + ' will have access. Manage exceptions in People.'
        : 'Only you have access until you add someone in People.'}</p>
      {error && <p role="alert">{error}</p>}
      <button type="submit" disabled={teams.pending}>Create shared folder</button>
    </form> : <div className="item-choices">
      <button type="button" onClick={() => {close(); window.location.hash = 'workspace-team'}}>Sign in to create a folder</button>
    </div>}
  </ItemPopover>
}

interface Member {
  username: string
  inherited: boolean
  invite: boolean
  blocked: boolean
}

async function readAccess(session: Session, body?: string): Promise<Array<Member>> {
  const rows: unknown = await (await request(session, 'access', body, { 'Content-Type': 'application/json' })).json()
  if (!Array.isArray(rows)) {throw new Error('Invalid member list.')}
  return rows.map((row: unknown) => {
    if (!row || typeof row !== 'object' || !('username' in row) || typeof row.username !== 'string' || !row.username ||
        !('invite' in row) || typeof row.invite !== 'boolean' || !('blocked' in row) || typeof row.blocked !== 'boolean' ||
        !('inherited' in row) || typeof row.inherited !== 'boolean') {throw new Error('Invalid member.')}
    return { username: row.username, invite: row.invite, blocked: row.blocked, inherited: row.inherited }
  })
}

export function TeamPeople({ session }: { session: Session }) {
  const [members, setMembers] = useState<Array<Member>>()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [name, setName] = useState('')
  const owner = session.owner === session.author
  useEffect(() => {
    if (session.demo || pending) {return}
    let live = true
    let timer: number
    async function refresh() {
      try {
        const rows = await readAccess(session)
        if (live) {setMembers(rows); setLoadError('')}
      } catch (error_) {if (live) {setMembers(undefined); setLoadError(explain(error_))}}
      if (live) {timer = window.setTimeout(refresh, 10_000)}
    }
    void refresh()
    return () => {live = false; clearTimeout(timer)}
  }, [session, pending])

  async function update(action: 'add' | 'block' | 'restore' | 'invite', username: string, enabled?: boolean) {
    if (pending) {return}
    setPending(true)
    setError('')
    try {
      setMembers(await readAccess(session, JSON.stringify({ action, username, enabled })))
      if (action === 'add') {setName('')}
    } catch (error_) {setError(explain(error_))} finally {setPending(false)}
  }

  if (session.demo) {return <p>The demo uses temporary guests. Join a team with an account to see its members.</p>}
  if (!members) {return loadError ? <p role="alert">{loadError}</p> : <p role="status">Loading members…</p>}
  const count = members.filter(member => !member.blocked).length
  const canAdd = members.some(member => member.username === session.author && member.invite)
  return <section className="team-members">
    {session.owner && <p>{canAdd ? 'Members can access this folder and its contents, including subfolders unless blocked.'
      : 'You can access this folder. You do not have permission to add people.'}</p>}
    {canAdd && <form className="hub-row" onSubmit={event => {event.preventDefault(); void update('add', name.trim())}}>
      <input className="grow" value={name} onChange={event => setName(event.currentTarget.value)}
        aria-label="Account username" placeholder="Username" autoComplete="off" maxLength={32} required />
      <button className="primary" disabled={pending || !name.trim()} type="submit">Add person</button>
    </form>}
    {error && <p role="alert">{error}</p>}
    <h3>{count} {count === 1 ? 'member' : 'members'}</h3>
    <ul className="hub-list" aria-label={'Members of ' + session.name}>
      {members.map(member => {
        const { username, inherited, invite, blocked } = member
        const isOwner = username === session.owner
        return <li key={username}>
          <span className="avatar" aria-hidden="true">{username[0].toUpperCase()}</span>
          <div className="grow">@{username}{username === session.author && ' (you)'}
            <small>{blocked ? 'Blocked here and below' : isOwner ? 'Owner' : inherited ? 'Inherited' : 'Member'}</small>
          </div>
          {owner && !isOwner ? <>
            {!blocked && <label><input type="checkbox" checked={invite} disabled={pending}
              aria-label={'Allow ' + username + ' to add people'}
              onChange={event => void update('invite', username, event.target.checked)} />Can add people</label>}
            <button type="button" disabled={pending} aria-label={(blocked ? 'Unblock ' : 'Block ') + username}
              onClick={() => {
                if (blocked) {void update('restore', username)}
                else if (window.confirm('Block @' + username + ' from ' + session.name + ' and all subfolders?')) {void update('block', username)}
              }}>{blocked ? 'Unblock' : 'Block'}</button>
          </> : invite && <small>Can add people</small>}
        </li>
      })}
    </ul>
  </section>
}
