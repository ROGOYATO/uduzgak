import { useEffect, useRef, useState } from 'react'
import { ItemPopover } from './ItemPopover'
import type { PopoverProps } from './ItemPopover'
import type { useTeams } from './TeamAccount'
import type { PageCommands } from './Pages'
import { SharedFileLinks } from './SharedFiles'
import { Actions } from './ItemActions'
import type { Organize } from './ItemActions'
import { WorkspaceIcon } from './WorkspaceIcon'
import { explain, request, shortcutId } from './team-api'
import type { Session } from './team-api'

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
  const [open, setOpen] = useState(Boolean(expanded || current))
  return <div className="tree-node team-branch">
    <a className="workspace-project-choice" href={'#' + base} title={team.name}
      aria-current={active === base ? 'page' : undefined}>
      <WorkspaceIcon name="teamFolder" /><span>{team.name}</span>
    </a>
    {!team.demo && <Actions item={{ kind: 'team', id: team.id, placeId: shortcutId(team.author, team.id), name: team.name, folder }} organize={organize} />}
    <details open={expanded || current || undefined} onToggle={event => setOpen(event.currentTarget.open)}>
      <summary aria-label={'Items in ' + team.name}><WorkspaceIcon name="chevron" /></summary>
      <div className="page-tree">
        {teams.filter(child => child.parent === team.id && !places.has(child.id)).map(child =>
          <TeamBranch key={child.id} team={child} teams={teams} ancestors={ancestors} places={places}
            active={active} expanded={expanded} organize={organize} />)}
        {open && <SharedFileLinks session={team} active={active} expanded={expanded} />}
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
  id: string
  pending: boolean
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
    const id = 'id' in row && typeof row.id === 'string' ? row.id : ''
    return { id, pending: 'pending' in row && row.pending === true, username: row.username, invite: row.invite, blocked: row.blocked, inherited: row.inherited }
  })
}

export function Identity({ label, id }: { label: string; id: string }) {
  const [copied, setCopied] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!copied) {return}
    const timer = window.setTimeout(() => setCopied(false), 1600)
    return () => window.clearTimeout(timer)
  }, [copied])
  async function copy() {
    try {await navigator.clipboard.writeText(id); setCopied(true)}
    catch {input.current?.focus(); input.current?.select()}
  }
  return <div className="team-id">
    <input aria-label={label} title={id} ref={input} readOnly value={id} onFocus={event => event.target.select()} />
    <button type="button" aria-label={'Copy ' + label} title={'Copy ' + label} onClick={() => void copy()}>
      <WorkspaceIcon name={copied ? 'check' : 'copy'} />
    </button>
  </div>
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

  async function update(action: 'add' | 'block' | 'restore' | 'invite' | 'approve' | 'reject', username: string, enabled?: boolean) {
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
  const requests = members.filter(member => member.pending)
  const people = members.filter(member => !member.pending)
  const count = people.filter(member => !member.blocked).length
  const canAdd = members.some(member => member.username === session.author && member.invite)
  return <section className="team-members">
    <small>Team ID</small><Identity label="Team ID" id={session.id} />
    {session.owner && <p>{canAdd ? 'Members can access this folder and its contents, including subfolders unless blocked.'
      : 'You can access this folder. You do not have permission to add people.'}</p>}
    {canAdd && <form className="hub-row" onSubmit={event => {event.preventDefault(); void update('add', name.trim())}}>
      <input className="grow" value={name} onChange={event => setName(event.currentTarget.value)}
        aria-label="Account username" placeholder="Username or user ID" autoComplete="off" maxLength={36} required />
      <button className="primary" disabled={pending || !name.trim()} type="submit">Add person</button>
    </form>}
    {error && <p role="alert">{error}</p>}
    {canAdd && requests.length > 0 && <>
      <h3>Join requests</h3>
      <ul className="hub-list">{requests.map(person => <li key={person.id}>
        <div className="grow">@{person.username}<small>{person.id}</small></div>
        <button disabled={pending} type="button" onClick={() => void update('approve', person.id)}>Approve</button>
        <button disabled={pending} type="button" onClick={() => void update('reject', person.id)}>Reject</button>
      </li>)}</ul>
    </>}
    <h3>{count} {count === 1 ? 'member' : 'members'}</h3>
    <ul className="hub-list" aria-label={'Members of ' + session.name}>
      {people.map(member => {
        const { username, inherited, invite, blocked } = member
        const isOwner = username === session.owner
        return <li key={username}>
          <span className="avatar" aria-hidden="true">{username[0].toUpperCase()}</span>
          <div className="grow">@{username}{username === session.author && ' (you)'}
            <details className="member-id"><summary>User ID</summary><Identity label={username + ' user ID'} id={member.id} /></details>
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
