import { useRef, useState } from 'react'
import { peopleFile } from '../shared/file-kinds.mjs'
import { ownerOf } from './api'
import type { Node } from './api'
import { changedAt, fileSize } from './format'
import { Icon, KindIcon } from './icons'
import { createPeople, dragSource, dropTarget, ItemMenu, KindButtons, mayRename, NewItem, RenameField, renameOnSecondClick, uploadAll, useCreate } from './items'
import { kindNames } from './kinds'
import type { NewKind } from './kinds'
import { hrefOf } from './paths'
import { Name } from './ui'
import { isConnected, useWorkspace } from './workspace'
import type { Workspace } from './workspace'
import { problemNames } from './ClosedFolder'

const limits = { none: 'Private', view: 'View only', edit: 'Can edit' }

/** Who else can open an item, in a word or two. */
function sharingOf(node: Node, folder: Node, workspace: Workspace) {
  if (node.problem) {return problemNames[node.problem]}
  if (ownerOf(node.path) !== workspace.me) {return isConnected(node, workspace) ? 'From ' + ownerOf(node.path) : node.access === folder.access ? '' : 'View only'}
  if (node.limit) {return limits[node.limit]}
  if (node.sharedWith) {return node.sharedWith === 1 ? '1 person' : node.sharedWith + ' people'}
  return ''
}

function Row({ node, folder }: { node: Node; folder: Node }) {
  const workspace = useWorkspace()
  const { home } = workspace
  const [renaming, setRenaming] = useState(false)
  return <tr data-item {...(renaming ? {} : dragSource(node))} {...(node.kind === 'folder' ? dropTarget(node, workspace) : {})}>
    <th scope="row">{renaming
      ? <span className="naming"><KindIcon kind={node.kind} /><RenameField node={node} close={() => setRenaming(false)} /></span>
      : <a href={hrefOf(node.path, home)} onClick={event => {if (mayRename(node, workspace)) {renameOnSecondClick(event, () => workspace.rename(node.path))}}}><KindIcon kind={node.kind} /><Name>{node.name}</Name></a>}</th>
    <td className="wide">{kindNames[node.kind]}</td>
    <td className="sharing">{sharingOf(node, folder, workspace)}</td>
    <td className="wide number">{node.kind === 'file' && node.size !== undefined ? fileSize(node.size) : ''}</td>
    <td className="wide number">{node.modified ? changedAt(node.modified) : ''}</td>
    <td className="row-menu"><ItemMenu node={node} rename={() => setRenaming(true)} /></td>
  </tr>
}

function Empty({ folder, choose }: { folder: Node; choose: (kind: NewKind) => void }) {
  const { home } = useWorkspace()
  const atRoot = folder.name === '/'
  return <div className="empty">
    <h2>{atRoot ? 'This is your root folder' : 'This folder is empty'}</h2>
    <p>{atRoot ? 'Only you can see it. Folders that others share with you appear here too.' : 'Create a file, or drop one here.'}</p>
    {atRoot && !home && <p>Files of your own need a server to keep them. That can be this computer, one you rent, or one at home.</p>}
    <div className="kind-grid"><KindButtons hints folder={folder} choose={choose} /></div>
  </div>
}

export function FolderView({ node }: { node: Node }) {
  const workspace = useWorkspace()
  const { me, home } = workspace
  const { choose, field } = useCreate(node)
  const input = useRef<HTMLInputElement>(null)
  const children = node.children ?? []
  const editable = node.access === 'edit'
  // The files that every root folder has do not count as something in it.
  const empty = children.every(child => child.kind === 'server') && !children.some(child => child.problem)
  const people = children.find(child => child.name === peopleFile)
  const mayShare = !people && ownerOf(node.path) === me && node.name !== '/'
  return <section className="folder" {...dropTarget(node, workspace)}>
    <div className="toolbar">
      {editable && <>
        <NewItem folder={node} choose={choose} />
        {(home || node.path) && <button type="button" onClick={() => input.current?.click()}><Icon name="upload" />Upload</button>}
        <input ref={input} type="file" multiple hidden onChange={event => {
          void uploadAll([...event.target.files ?? []], node, workspace)
          event.target.value = ''
        }} />
      </>}
      {people && <a className="button" href={hrefOf(people.path, home)}><Icon name="people" />People</a>}
      {mayShare && <button type="button" onClick={() => {void createPeople(node, workspace)}}><Icon name="people" />Share</button>}
    </div>
    {empty && !field && editable && <Empty folder={node} choose={choose} />}
    {children.length === 0 && !editable && <p className="empty">Nothing here is shared with you.</p>}
    {(children.length > 0 || field) && <table className="files">
      <thead><tr>
        <th scope="col">Name</th><th scope="col" className="wide">Type</th><th scope="col">Sharing</th>
        <th scope="col" className="wide number">Size</th><th scope="col" className="wide number">Changed</th><th scope="col"><span className="hidden">Actions</span></th>
      </tr></thead>
      <tbody>{field && <tr><th scope="row" colSpan={6}>{field}</th></tr>}{children.map(child => <Row key={child.path} node={child} folder={node} />)}</tbody>
    </table>}
  </section>
}
