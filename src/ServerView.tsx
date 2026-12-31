import { useState } from 'react'
import { peopleFile } from '../shared/file-kinds.mjs'
import { change, changeAccount, read, readAccount, serverOf } from './api'
import type { Node, Served } from './api'
import { forgetPlaces, share, wake } from './connections'
import { useLive } from './hooks'
import { KindIcon } from './icons'
import { hrefOf } from './paths'
import { Name, Notice } from './ui'
import { open, useWorkspace } from './workspace'

function FolderRow({ folder, missing, server, update }: { folder: Served; missing: Array<Served>; server: string; update: (action: () => Promise<object | void>) => void }) {
  const { home } = useWorkspace()
  const path = server + '/' + folder.name
  return <li>
    <label className="person file"><input type="checkbox" checked={folder.offered} onChange={() => update(() => folder.offered ? change('share', path, { off: true }) : share(path))} />
      <KindIcon kind="folder" /><Name>{folder.name}</Name></label>
    {folder.offered && <>
      <code>{folder.id}</code>
      <a href={hrefOf(path + '/' + peopleFile, home)}>{folder.password ? 'People and password' : 'People'}</a>
    </>}
    {!folder.id && missing.length > 0 && <select aria-label={folder.name + ' was called'} value="" onChange={event => update(() => change('share', path, { id: event.target.value }))}>
      <option value="">Was it renamed?</option>
      {missing.map(({ id, name }) => <option key={id} value={id}>It was “{name}”</option>)}
    </select>}
  </li>
}

function Folders({ server }: { server: string }) {
  const { perform } = useWorkspace()
  const { data, error, reload } = useLive(() => read('server', server), 5)
  if (error) {return <Notice alert>{error}</Notice>}
  if (!data) {return null}
  if (data.invalid) {return <Notice alert>This file has a mistake in it, so nothing is shared. Correct it on the server.</Notice>}
  const missing = data.folders.filter(folder => folder.missing)
  const update = (action: () => Promise<object | void>) => {void perform(action).then(reload)}
  return <section aria-labelledby="served-title">
    <h2 id="served-title">Folders to share through this server</h2>
    <p>Only you can open the others. Unticking one deletes nothing, and it keeps its ID and people.</p>
    <ul className="settings">
      {data.folders.filter(folder => !folder.missing).map(folder => <FolderRow key={folder.name} folder={folder} missing={missing} server={server} update={update} />)}
      {missing.map(folder => <li key={folder.id}>
        <span className="person file"><KindIcon kind="folder" /><Name>{folder.name}</Name><small>No longer on the disk</small></span>
        <button type="button" className="quiet" onClick={() => update(() => change('share', server + '/' + folder.name, { off: true }))}>Forget it</button>
      </li>)}
    </ul>
    {!data.folders.length && <p className="hint">There are no folders on it yet. Create one in the root folder.</p>}
  </section>
}

function Address({ id, address }: { id: string; address: string }) {
  const { perform } = useWorkspace()
  const [text, setText] = useState(address)
  const [state, setState] = useState('')
  const local = address.startsWith('/')
  if (local) {return <p>It runs on the same computer as the app, so other people can only reach it where they can open this page.</p>}
  return <>
    <form className="add-person" onSubmit={event => {
      event.preventDefault()
      void perform(async () => {
        await changeAccount('server-address', { id, address: text })
        wake(id)
        setState('')
      })
    }}>
      <input type="url" aria-label="Address" required value={text} autoComplete="off" spellCheck={false} onChange={event => setText(event.target.value)} />
      <button type="submit" disabled={text === address}>Change</button>
      <button type="button" onClick={() => {
        setState('Checking…')
        void perform(async () => {
          const { reachable } = await readAccount('reachable', { server: id })
          setState(reachable ? 'Others can reach this server.' : 'Nobody outside can reach it yet. It needs an address that starts with https://, and a router or firewall that lets port 443 through.')
        }).then(done => {if (!done) {setState('')}})
      }}>Check from outside</button>
    </form>
    {state && <p role="status">{state}</p>}
  </>
}

export function ServerView({ node }: { node: Node }) {
  const { servers, target, setTarget, home, perform, notify } = useWorkspace()
  const [removing, setRemoving] = useState(false)
  const id = serverOf(node.path)
  const address = servers.find(server => server.id === id)?.address ?? ''
  const offline = node.problem === 'offline'
  return <div className="people">
    {offline && <Notice alert>This server does not answer, so its files and folders are not here right now. Check that it is running and that the address below is right.</Notice>}
    {node.problem === 'outdated' && <Notice>This server needs an update to work with the app. In its folder <strong>file-server</strong>, run <code>git pull</code> and <code>docker compose up -d --build</code>. Your files stay as they are.</Notice>}
    {!offline && <Folders server={id} />}
    {servers.length > 1 && !offline && <section aria-labelledby="new-title">
      <h2 id="new-title">New items</h2>
      <label className="check"><input type="checkbox" checked={target === id} disabled={target === id} onChange={() => setTarget(id)} />Keep what I create in the root folder on this server</label>
    </section>}
    <section aria-labelledby="address-title">
      <h2 id="address-title">Address</h2>
      <Address key={address} id={id} address={address} />
      <p className="hint">Folder IDs keep working when the address changes. Back up the server yourself: nobody else has a copy.</p>
    </section>
    <section aria-labelledby="remove-title">
      <h2 id="remove-title">Disconnect</h2>
      {removing ? <>
        <p>All its files leave your root folder and nobody can open its shared folders. Their IDs stop working for good. The files stay on the server.</p>
        <div className="toolbar">
          <button type="button" className="danger" onClick={() => {void perform(async () => {
            await changeAccount('server-remove', { id })
            forgetPlaces()
            open('', home)
          }).then(done => {if (done) {notify('Disconnected the server.')}})}}>Disconnect this server</button>
          <button type="button" onClick={() => setRemoving(false)}>Keep it</button>
        </div>
      </> : <button type="button" onClick={() => setRemoving(true)}>Disconnect this server…</button>}
    </section>
  </div>
}
