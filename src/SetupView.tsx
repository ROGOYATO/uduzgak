import { useState } from 'react'
import { change, changeAccount, setServer } from './api'
import { forgetPlaces, wake } from './connections'
import { useWorkspace } from './workspace'

/** Connects the server that printed this link to the account. */
function Claim({ code, address }: { code: string; address: string }) {
  const { me, perform, notify } = useWorkspace()
  const [busy, setBusy] = useState(false)
  async function connect(name: string) {
    setBusy(true)
    const done = await perform(async () => {
      const { id } = await changeAccount('server-add', { address })
      try {
        setServer(id, address, me)
        await change('claim', id, { code, name })
      } catch (error) {
        await changeAccount('server-remove', { id })
        throw error
      }
      wake(id)
      location.hash = '#/'
    })
    setBusy(false)
    if (done) {notify('Your server is ready. Its file in the root folder has the settings.')}
  }
  return <section aria-labelledby="claim-title">
    <h2 id="claim-title">Connect this server to {me}</h2>
    <p>The server at <strong>{address}</strong> will keep your files. Only continue if you started it yourself: whoever runs a server can read what is on it.</p>
    <form className="add-person" onSubmit={event => {
      event.preventDefault()
      void connect(String(new FormData(event.currentTarget).get('name')))
    }}>
      <input name="name" aria-label="Name of the server" defaultValue="My files" required maxLength={40} autoComplete="off" />
      <button type="submit" className="primary" disabled={busy}>Connect</button>
    </form>
  </section>
}

function Embed() {
  const { perform, notify } = useWorkspace()
  return <section aria-labelledby="embed-title">
    <h2 id="embed-title">On this computer</h2>
    <p>The app runs here, so it can keep your files here too. Good for trying things out.</p>
    <form className="add-person" onSubmit={event => {
      event.preventDefault()
      const name = String(new FormData(event.currentTarget).get('name'))
      void perform(async () => {
        await changeAccount('server-add', { local: true, name })
        forgetPlaces()
        location.hash = '#/'
      }).then(done => {if (done) {notify('Your files are kept on this computer.')}})
    }}>
      <input name="name" aria-label="Name of the server" defaultValue="My files" required maxLength={40} autoComplete="off" />
      <button type="submit" className="primary">Keep files here</button>
    </form>
  </section>
}

export function SetupView({ hash }: { hash: string }) {
  const { embed } = useWorkspace()
  const link = new URLSearchParams(hash.slice(1))
  const code = link.get('setup')
  const address = link.get('address')
  if (code && address) {return <div className="people"><Claim code={code} address={address} /></div>}
  return <div className="people">
    <p>A server keeps your files and lets others open the folders you share. It can be a computer you rent, or one at home that stays on.</p>
    {embed && <Embed />}
    <section aria-labelledby="docker-title">
      <h2 id="docker-title">With Docker</h2>
      <p>Get a copy of <a href="https://github.com/ysoktar/uduzgak" target="_blank" rel="noreferrer">the uduzgak repository</a> onto the computer. In its folder <strong>file-server</strong>, copy <code>example.env</code> to <code>.env</code> and fill in the copy, starting with:</p>
      <pre className="plain">{'WEBSITE=' + location.origin + '\nDOMAIN=files.example.com'}</pre>
      <p>Use your own domain. The README explains how to point it at a computer at home. Then run this in the same folder:</p>
      <pre className="plain">{'docker compose up -d --build\ndocker compose logs files'}</pre>
      <p>The last command shows a link. Open it here to connect the server to your account.</p>
    </section>
    <section aria-labelledby="node-title">
      <h2 id="node-title">With Node.js</h2>
      <p>Without a domain it only works on that computer, which is enough to try it:</p>
      <pre className="plain">{'UDUZGAK_APP=' + location.origin + ' npm run server'}</pre>
    </section>
  </div>
}
