import { useEffect, useEffectEvent, useState } from 'react'
import { readAccount, setAccount as setRequestAccount } from './api'
import type { Account } from './api'
import { Desk } from './Desk'
import { messageOf } from './hooks'
import { SignIn } from './SignIn'

export function App() {
  const [account, setAccount] = useState<Account>()
  const [error, setError] = useState<string>()

  function enter(next: Account) {
    setRequestAccount(next.username ?? '', load)
    setAccount(next)
    setError(undefined)
  }

  function load() {
    readAccount('account').then(enter, (error_: unknown) => setError(messageOf(error_)))
  }
  const start = useEffectEvent(load)
  useEffect(() => start(), [])

  if (error) {
    return <main className="center"><p role="alert">{error}</p><button type="button" onClick={load}>Try again</button></main>
  }
  if (!account) {return null}
  if (!account.username) {return <SignIn account={account} enter={enter} />}
  return <Desk key={account.username} me={account.username} embed={account.embed} enter={enter} />
}
