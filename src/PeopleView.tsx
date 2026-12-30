import { useState } from 'react'
import { change, read } from './api'
import type { Access, Member, Node, People } from './api'
import { useLive } from './hooks'
import { KindIcon } from './icons'
import { accessNames } from './kinds'
import { parentOf } from './paths'
import { Name, Notice } from './ui'
import { open, useWorkspace } from './workspace'

const levels: Array<Access> = ['edit', 'view', 'none']
const itemNames: Record<Access, string> = { edit: 'Can edit', view: 'Can view', none: 'Private' }

function AccessSelect({ label, value, names, inherited, onChange }: {
  label: string
  value: Access | null
  names: Record<Access, string>
  /** Text for having no setting here. Leave it out when there must be one. */
  inherited?: string
  onChange: (access: Access | null) => void
}) {
  return <select aria-label={label} value={value ?? ''} data-access={value ?? 'inherited'}
    onChange={event => onChange(levels.find(level => level === event.target.value) ?? null)}>
    {inherited && <option value="">{inherited}</option>}
    {levels.map(access => <option key={access} value={access}>{names[access]}</option>)}
  </select>
}

type Save = (body: { access: Access | null; person?: string; item?: string }) => Promise<boolean>

function MemberRow({ member, owns, save }: { member: Member; owns: boolean; save: Save }) {
  const { username, access, here } = member
  const { me } = useWorkspace()
  return <li>
    <span className="person">{username}{username === me && ' (you)'}{!here && <small>From a folder above</small>}</span>
    {owns ? <AccessSelect label={'Access for ' + username} value={here ? access : null} names={accessNames}
      inherited={here ? undefined : accessNames[access]} onChange={next => {void save({ person: username, access: next })}} />
      : <span>{accessNames[access]}</span>}
    {owns && here && <button type="button" className="quiet" aria-label={'Remove ' + username} onClick={() => {void save({ person: username, access: null })}}>Remove</button>}
  </li>
}

function AddPerson({ save }: { save: Save }) {
  const [person, setPerson] = useState('')
  const [access, setAccess] = useState<Access>('edit')
  return <form className="add-person" onSubmit={event => {
    event.preventDefault()
    void save({ person: person.trim(), access }).then(done => {if (done) {setPerson('')}})
  }}>
    <input aria-label="Username to add" placeholder="Username" required value={person} autoCapitalize="none" autoComplete="off" spellCheck={false}
      onChange={event => setPerson(event.target.value)} />
    <AccessSelect label="Access for the new person" value={access} names={accessNames} onChange={next => setAccess(next ?? 'edit')} />
    <button type="submit" className="primary" disabled={!person.trim()}>Add</button>
  </form>
}

function Shares({ people, save }: { people: People; save: Save }) {
  return <section aria-labelledby="shares-title">
    <h2 id="shares-title">What this folder shares</h2>
    <p>Set the most other people can do with each item. It never gives someone more than their own access above.</p>
    <ul className="settings">
      <li>
        <span className="person"><strong>Default</strong><small>For new items, and items without their own setting</small></span>
        <AccessSelect label="Default" value={people.everythingElse} names={itemNames} onChange={access => {void save({ access })}} />
      </li>
      {people.items.map(item => <li key={item.name}>
        <span className="person file"><KindIcon kind={item.kind} /><Name>{item.name}</Name></span>
        <AccessSelect label={item.name} value={item.access} names={itemNames} inherited={'Default (' + itemNames[people.everythingElse].toLowerCase() + ')'}
          onChange={access => {void save({ item: item.name, access })}} />
      </li>)}
    </ul>
  </section>
}

export function PeopleView({ node }: { node: Node }) {
  const { me, perform, notify } = useWorkspace()
  const folder = parentOf(node.path)
  const { data: people, error, set } = useLive(() => read('people', folder), 5)
  if (error) {return <Notice alert>{error}</Notice>}
  if (!people) {return null}
  const owns = people.owner === me
  const save: Save = body => perform(async () => set(await change('people', folder, body)))
  if (people.invalid) {
    return <Notice alert>This file has a mistake in it, so the folder is not shared with anyone. Correct it on the server, or use the menu above to stop sharing and start again.</Notice>
  }
  const mine = people.members.find(member => member.username === me)
  return <div className="people">
    <section aria-labelledby="people-title">
      <h2 id="people-title">Who can open this folder</h2>
      <ul className="settings">
        <li><span className="person">{people.owner}{owns && ' (you)'}</span><span>Owner</span></li>
        {people.members.map(member => <MemberRow key={member.username} member={member} owns={owns} save={save} />)}
      </ul>
      {owns ? <AddPerson save={save} /> : <p className="hint">Only {people.owner} can change this.</p>}
      {mine?.here && <button type="button" onClick={() => {
        void perform(() => change('people', folder, { leave: true })).then(done => {
          if (!done) {return}
          open(me, me)
          notify('You left the folder.')
        })
      }}>Leave this folder</button>}
    </section>
    {owns && <Shares people={people} save={save} />}
    {owns && <p className="hint">Folders inside follow these settings. Add a People file to one of them to make an exception.</p>}
  </div>
}
