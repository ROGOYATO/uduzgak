import { useState } from 'react'
import { demoPassword, demoUsers } from '../shared/demo-users.mjs'
import { changeAccount } from './api'
import type { Account } from './api'
import { messageOf } from './hooks'
import { Notice } from './ui'

export function SignIn({ account, enter }: { account: Account; enter: (account: Account) => void }) {
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  async function submit(username: string, password: string) {
    setBusy(true)
    setError(undefined)
    try {
      enter(await (creating ? changeAccount('account/register', { username, password })
        : changeAccount('account/login', { username, password })))
    } catch (error_) {
      setError(messageOf(error_))
      setBusy(false)
    }
  }

  return <main className="sign-in">
    <h1><span className="slash">/</span>uduzgak</h1>
    <p>{location.hash.startsWith('#join=') ? 'Someone shared a folder with you. Sign in to open it.' : 'Tasks, notes and chats are files. Put them in folders, and share the folders.'}</p>
    <form action={data => submit(String(data.get('username')), String(data.get('password')))}>
      <label>Username<input name="username" required autoComplete="username" autoCapitalize="none" spellCheck={false} /></label>
      <label>Password
        <input name="password" type="password" required minLength={creating ? 12 : undefined}
          autoComplete={creating ? 'new-password' : 'current-password'} aria-describedby={creating ? 'password-hint' : undefined} />
        {creating && <small id="password-hint">At least 12 characters. Keep it safe, because it cannot be reset yet.</small>}
      </label>
      {error && <Notice alert>{error}</Notice>}
      <button type="submit" className="primary" disabled={busy}>{creating ? 'Create account' : 'Sign in'}</button>
      <button type="button" className="link" onClick={() => {
        setCreating(!creating)
        setError(undefined)
      }}>{creating ? 'I already have an account' : 'Create an account'}</button>
    </form>
    {account.demo && !creating && <section aria-labelledby="demo-title">
      <h2 id="demo-title">Try it with a demo user</h2>
      <p>Start as demo-ada and open “People” in “Robot project” to copy its link. Then open the link in a private window as one of the others.</p>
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
