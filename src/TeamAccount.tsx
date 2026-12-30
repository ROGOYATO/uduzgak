import { useEffect, useRef, useState } from 'react'
import { explain, request } from './team-api'
import type { Session } from './team-api'
import { WorkspaceIcon } from './WorkspaceIcon'

type Action = 'login' | 'register' | 'join' | 'leave' | 'logout' | 'create'
interface Account { created?: string; username: string | null; teams: Array<Session> }
const signedOut: Account = { username: null, teams: [] }
const marker = 'uduzgak.team-session'

function hasSession() {
  try {return Boolean(localStorage.getItem(marker))} catch {return true}
}

function teamInfo(value: unknown) {
  if (!value || typeof value !== 'object' || !('id' in value) || typeof value.id !== 'string' ||
    !/^[a-f0-9-]{36}$/.test(value.id) || !('name' in value) || typeof value.name !== 'string') {
    throw new Error('Invalid team details.')
  }
  const owner = 'owner' in value && typeof value.owner === 'string' ? value.owner : undefined
  const parent = 'parent' in value && typeof value.parent === 'string' ? value.parent : undefined
  return { id: value.id, name: value.name, owner, parent }
}

async function account(action?: Action, data?: Record<string, string>): Promise<Account> {
  const response = await fetch('/team/account' + (action ? '/' + action : ''), {
    method: action ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(15_000),
    headers: { 'X-Uduzgak': '1', 'Content-Type': 'application/json' },
    body: action ? JSON.stringify(data) : undefined,
  })
  if (action === 'create' && !response.ok) {throw new Error('Could not create this folder. Check its name, depth and your permissions.')}
  if (response.status === 401) {throw new Error(action === 'login' ? 'Incorrect username or password.' : 'Sign in again.')}
  if (response.status === 403) {throw new Error('Check the team key and use HTTPS or localhost.')}
  if (response.status === 409) {throw new Error('That username is taken.')}
  if (response.status === 429) {throw new Error('Too many attempts. Try again in a minute.')}
  if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) {
    throw new Error('Could not reach the account service. Check the team server and try again.')
  }
  const result: unknown = await response.json()
  if (!result || typeof result !== 'object' || !('username' in result) || !('teams' in result) || !Array.isArray(result.teams)) {
    throw new Error('Invalid account details.')
  }
  const author = result.username
  if (author === null) {return signedOut}
  if (typeof author !== 'string') {throw new Error('Invalid username.')}
  const created = 'created' in result && typeof result.created === 'string' ? result.created : undefined
  return { created, username: author, teams: result.teams.map((item: unknown) => ({ ...teamInfo(item), author })) }
}

function openTeam(id?: string) {
  window.location.hash = id ? 'workspace-team/' + id + '/' : 'workspace-team'
}

export function useTeams() {
  const [current, setCurrent] = useState(signedOut)
  const [demo, setDemo] = useState<Session>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const revision = useRef(0)
  useEffect(() => {
    function refresh() {
      const version = ++revision.current
      if (!hasSession()) {setCurrent(signedOut); return}
      void account().then(next => {
        if (revision.current === version) {setCurrent(next); setError('')}
      }).catch((error_: unknown) => {
        if (revision.current === version) {setError(explain(error_))}
      })
    }
    function changed(event: StorageEvent) {
      if (event.key === marker || event.key === null) {refresh()}
    }
    refresh()
    window.addEventListener('storage', changed)
    window.addEventListener('team-access-changed', refresh)
    return () => {
      window.removeEventListener('storage', changed)
      window.removeEventListener('team-access-changed', refresh)
    }
  }, [])

  useEffect(() => {
    if (!current.username || pending) {return}
    const version = revision.current
    let live = true
    const refresh = async () => {
      if (document.hidden) {return}
      try {
        const next = await account()
        if (live && version === revision.current && (current.username !== next.username || JSON.stringify(current.teams) !== JSON.stringify(next.teams))) {
          setCurrent(next)
        }
      } catch { /* Retry on the next refresh. */ }
    }
    const check = () => void refresh()
    const timer = window.setInterval(check, 15_000)
    window.addEventListener('focus', check)
    return () => {live = false; clearInterval(timer); window.removeEventListener('focus', check)}
  }, [current, pending])

  async function change(action: Action, fields: Record<string, string> = {}) {
    setPending(true)
    setError('')
    const version = ++revision.current
    try {
      const next = await account(action, { username: current.username ?? '', ...fields })
      if (version !== revision.current) {return}
      setCurrent(next)
      try {
        if (next.username) {localStorage.setItem(marker, crypto.randomUUID())}
        else {localStorage.removeItem(marker)}
      } catch { /* The cookie still authenticates this browser. */ }
      if (action === 'logout') {setDemo(undefined)}
      if (action === 'create') {
        openTeam(next.created)
        return next.created
      }
      const target = action === 'join' ? next.teams.find(team => !current.teams.some(entry => entry.id === team.id))
        : action === 'leave' ? undefined : next.teams[0]
      openTeam(target?.id)
      if (action === 'join' && !target) {setError('You already belong to that team.')}
    } catch (error_) {
      if (action === 'create') {throw error_}
      setError(explain(error_))
    } finally {setPending(false)}
  }

  async function tryDemo(author: string) {
    setPending(true)
    setError('')
    try {
      const response = await fetch('/team/demo', { method: 'POST', redirect: 'error' })
      const result: unknown = response.ok ? await response.json() : null
      if (!result || typeof result !== 'object' || !('token' in result) || typeof result.token !== 'string') {
        throw new Error('Start the local app with npm run dev to use the demo team.')
      }
      const info = teamInfo(await (await request({ token: result.token }, 'info')).json())
      setDemo({ ...info, token: result.token, author: author || 'Guest', demo: true })
      openTeam(info.id)
    } catch (error_) {setError(explain(error_))} finally {setPending(false)}
  }

  return {
    username: current.username, sessions: demo ? [...current.teams, demo] : current.teams,
    change, tryDemo, pending, error, clearError: () => setError(''),
    leave(session: Session) {
      if (session.demo) {setDemo(undefined); openTeam()}
      else if (window.confirm('Leave ' + session.name + '? You will need a team key to rejoin.')) {
        void change('leave', { team: session.id })
      }
    },
  }
}

export function JoinTeam({ teams }: { teams: ReturnType<typeof useTeams> }) {
  const [register, setRegister] = useState(false)
  const { username, pending } = teams
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)
  const action = username ? 'join' : register ? 'register' : 'login'
  const submit = username ? 'Join team' : register ? 'Create account' : 'Sign in'
  return <div className="join">
    <form className="hub-box" key={action} onSubmit={event => {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      const data: Record<string, string> = {}
      if (!username) {
        data.username = String(form.get('username')).trim()
        data.password = String(form.get('password'))
      }
      if (action !== 'login') {data.key = String(form.get('key')).trim()}
      void teams.change(action, data)
    }}>
      <WorkspaceIcon name={username ? 'people' : 'lock'} />
      <h3>{username ? 'Add a team' : register ? 'Create your account' : 'Sign in to your teams'}</h3>
      <p>{username ? 'Ask a member for the team key.' : register ? 'Use your first team key to join.' : 'Each team opens as a folder in /.'}</p>
      {!username && <>
        <label>Username<input name="username" autoComplete="username" minLength={3} maxLength={32}
          pattern="[a-zA-Z0-9][a-zA-Z0-9._\-]{2,31}" required disabled={pending} />
          {register && <small>3–32 characters. Start with a letter or number. Dots, hyphens and underscores are allowed.</small>}
        </label>
        <label>Password<input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'}
          required minLength={12} maxLength={256} disabled={pending} />
          {register && <small>At least 12 characters.</small>}
        </label>
      </>}
      {action !== 'login' && <label>Team key<input name="key" type="password" required autoComplete="off" disabled={pending} /></label>}
      <button type="submit" className="primary" disabled={pending}>{pending ? 'Connecting…' : submit}</button>
      {!username && <button className="account-switch" type="button" disabled={pending}
        onClick={() => {teams.clearError(); setRegister(!register)}}>
        {register ? 'Already registered? Sign in' : 'Create account'}
      </button>}
      {local && !register && <div className="demo-choice">
        <button type="button" disabled={pending} onClick={event => {
          const data = new FormData(event.currentTarget.form ?? undefined)
          void teams.tryDemo(username ?? String(data.get('username') ?? '').trim())
        }}>Try demo team</button>
        <small>No account needed. Shared across local tabs until the server restarts. Use test data only.</small>
      </div>}
    </form>
  </div>
}
