import { useState } from 'react'
import { demoPassword, demoUsers } from '../shared/demo-users.mjs'
import { change } from './api'
import type { Account } from './api'
import { messageOf } from './hooks'
import { Notice } from './ui'

export function SignIn({ account, enter }: { account: Account; enter: (account: Account) => void }) {
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  async function submit(username: string, password: string, key?: string) {
    setBusy(true)
    setError(undefined)
    try {
      enter(await (creating ? change('account/register', undefined, { username, password, key })
        : change('account/login', undefined, { username, password })))
    } catch (error_) {
      setError(messageOf(error_))
      setBusy(false)
    }
  }

  return <main className="sign-in">
    <h1><span className="slash">/</span>uduzgak</h1>
    <p>Tasks, notes and chats are files. Put them in folders, and share the folders.</p>
    <form action={data => submit(String(data.get('username')), String(data.get('password')), String(data.get('key') ?? '') || undefined)}>
      <label>Username<input name="username" required autoComplete="username" autoCapitalize="none" spellCheck={false} /></label>
      <label>Password
        <input name="password" type="password" required minLength={creating ? 12 : undefined}
          autoComplete={creating ? 'new-password' : 'current-password'} aria-describedby={creating ? 'password-hint' : undefined} />
        {creating && <small id="password-hint">At least 12 characters</small>}
      </label>
      {creating && account.needsKey && <label>Sign-up key
        <input name="key" required autoComplete="off" aria-describedby="key-hint" />
        <small id="key-hint">Whoever runs this server has it</small>
      </label>}
      {error && <Notice alert>{error}</Notice>}
      <button type="submit" className="primary" disabled={busy}>{creating ? 'Create account' : 'Sign in'}</button>
      <button type="button" className="link" onClick={() => {
        setCreating(!creating)
        setError(undefined)
      }}>{creating ? 'I already have an account' : 'Create an account'}</button>
    </form>
    {account.demo && !creating && <section aria-labelledby="demo-title">
      <h2 id="demo-title">Try it with a demo user</h2>
      <p>They share a folder. Open a second one in a private window to see both sides.</p>
      <ul className="demo-users">
        {demoUsers.map(({ username, role }) => <li key={username}>
          <button type="button" disabled={busy} onClick={() => {void submit(username, demoPassword)}}>
            <strong>{username}</strong><span>{role}</span>
          </button>
        </li>)}
      </ul>
      <p><small>Password for all three: <code>{demoPassword}</code>. They only work on this computer.</small></p>
    </section>}
  </main>
}
