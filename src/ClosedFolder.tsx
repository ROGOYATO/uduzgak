import { useState } from 'react'
import { change, ownerOf, serverOf } from './api'
import type { Node, Problem } from './api'
import { wake } from './connections'
import { useWorkspace } from './workspace'

export const problemNames: Record<Problem, string> = {
  offline: 'Offline', missing: 'Not shared', closed: 'No access', password: 'Password', outdated: 'Update',
}

/** A folder you connected to, and what it takes to open it. */
export function ClosedFolder({ node, problem }: { node: Node; problem: Problem }) {
  const { me, perform } = useWorkspace()
  const [password, setPassword] = useState('')
  const owner = ownerOf(node.path)
  const from = owner && owner !== me ? owner : 'its owner'
  if (problem === 'password') {
    return <div className="closed-folder">
      <h2>This folder has a password</h2>
      <p>Whoever gave you the ID knows it. You only enter it once.</p>
      <form className="add-person" onSubmit={event => {
        event.preventDefault()
        void perform(() => change('join', serverOf(node.path), { folder: node.id ?? '', password }))
      }}>
        <input type="password" aria-label="Folder password" autoComplete="off" autoFocus required value={password} onChange={event => setPassword(event.target.value)} />
        <button type="submit" className="primary" disabled={!password}>Open</button>
      </form>
    </div>
  }
  if (problem === 'closed') {
    return <div className="closed-folder">
      <h2>You are not on the list of this folder</h2>
      <p>Ask {from} to add <strong>{me}</strong> to it. It opens here by itself as soon as they do.</p>
    </div>
  }
  if (problem === 'missing') {
    return <div className="closed-folder">
      <h2>This folder is not shared right now</h2>
      <p>It comes back by itself if {from} shares it again. Until then you can leave it here, or remove it in the menu above.</p>
    </div>
  }
  return <div className="closed-folder">
    <h2>The server of this folder does not answer</h2>
    <p>It may be turned off. The files are safe on it, and the folder opens again when it is back.</p>
    <button type="button" onClick={() => {
      wake(serverOf(node.path))
      void perform(() => Promise.resolve())
    }}>Try again</button>
  </div>
}
