import { useEffect, useState } from 'react'
import { Actions } from './ItemActions'
import type { Organize } from './ItemActions'
import { WorkspaceIcon } from './WorkspaceIcon'
import { explain, request } from './team-api'
import type { Session } from './team-api'

export const teamTools = [
  ['chat', 'Chat', 'chat'],
  ['tasks', 'Tasks', 'list'],
  ['files', 'Files', 'clip'],
  ['people', 'People', 'people'],
] as const

export function TeamBranch({ team, folder, active, expanded, organize }: {
  team: Session
  folder?: string
  active: string
  expanded?: boolean
  organize?: Organize
}) {
  const base = 'workspace-team/' + team.id + '/'
  const current = active.startsWith(base)
  return <div className="tree-node team-branch">
    <a className="workspace-project-choice" href={'#' + base} title={team.name}
      aria-current={active === base ? 'page' : undefined}>
      <WorkspaceIcon name="teamFolder" /><span>{team.name}</span>
    </a>
    <Actions item={{ kind: 'team', id: team.id, name: team.name, folder }} organize={organize} />
    <details open={expanded || current || undefined}>
      <summary aria-label={'Items in ' + team.name}><WorkspaceIcon name="chevron" /></summary>
      <div className="page-tree">
        {teamTools.map(([view, label, icon]) => <div className="item-row" key={view}>
          <a href={'#' + base + view} aria-current={active === base + view ? 'page' : undefined}>
            <WorkspaceIcon name={icon} /><span>{label}</span>
          </a>
        </div>)}
      </div>
    </details>
  </div>
}

export function TeamPeople({ session }: { session: Session }) {
  const [members, setMembers] = useState<Array<string>>()
  const [error, setError] = useState('')
  useEffect(() => {
    if (session.demo) {return}
    let live = true
    let timer: number
    async function refresh() {
      try {
        const names: unknown = await (await request(session, 'members')).json()
        if (!Array.isArray(names) || !names.every(name => typeof name === 'string')) {throw new Error('Invalid member list.')}
        if (live) {setMembers(names); setError('')}
      } catch (error_) {if (live) {setMembers(undefined); setError(explain(error_))}}
      if (live) {timer = window.setTimeout(refresh, 10_000)}
    }
    void refresh()
    return () => {live = false; clearTimeout(timer)}
  }, [session])
  if (session.demo) {return <p>The demo uses temporary guests. Join a team with an account to see its members.</p>}
  if (error) {return <p role="alert">{error}</p>}
  if (!members) {return <p role="status">Loading members…</p>}
  return <section className="team-members">
    <h3>{members.length} {members.length === 1 ? 'member' : 'members'}</h3>
    <ul className="hub-list" aria-label={'Members of ' + session.name}>
      {members.map(name => <li key={name}>
        <span className="avatar" aria-hidden="true">{name[0].toUpperCase()}</span>
        <span>@{name}</span>{name === session.author && <small>You</small>}
      </li>)}
    </ul>
  </section>
}
