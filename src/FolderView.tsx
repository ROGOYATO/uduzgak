import { useRef } from 'react'
import { peopleFile } from '../shared/file-kinds.mjs'
import type { Node } from './api'
import { changedAt, fileSize } from './format'
import { Icon, KindIcon } from './icons'
import { createPeople, dragSource, dropTarget, ItemMenu, KindButtons, NewItem, uploadAll, useCreate } from './items'
import { kindNames } from './kinds'
import { hrefOf } from './paths'
import { Name } from './ui'
import { ownerOf, useWorkspace } from './workspace'

const limits = { none: 'Private', view: 'View only', edit: 'Can edit' }

/** Who else can open an item, in a word or two. */
function sharingOf(node: Node, folder: Node, me: string) {
  if (ownerOf(node.path) !== me) {return folder.path === me ? 'From ' + ownerOf(node.path) : node.access === folder.access ? '' : 'View only'}
  if (node.limit) {return limits[node.limit]}
  if (node.sharedWith) {return node.sharedWith === 1 ? '1 person' : node.sharedWith + ' people'}
  return ''
}

function Row({ node, folder }: { node: Node; folder: Node }) {
  const workspace = useWorkspace()
  const { me } = workspace
  return <tr {...dragSource(node)} {...(node.kind === 'folder' ? dropTarget(node, workspace) : {})}>
    <th scope="row"><a href={hrefOf(node.path, me)}><KindIcon kind={node.kind} /><Name>{node.name}</Name></a></th>
    <td className="wide">{kindNames[node.kind]}</td>
    <td className="sharing">{sharingOf(node, folder, me)}</td>
    <td className="wide number">{node.kind === 'file' && node.size !== undefined ? fileSize(node.size) : ''}</td>
    <td className="wide number">{changedAt(node.modified)}</td>
    <td className="row-menu"><ItemMenu node={node} /></td>
  </tr>
}

function Empty({ folder }: { folder: Node }) {
  const { choose, dialog } = useCreate(folder)
  return <div className="empty">
    <h2>{folder.name === '/' ? 'This is your root folder' : 'This folder is empty'}</h2>
    <p>{folder.name === '/' ? 'Only you can see it. Folders you share, and folders shared with you, appear here too.' : 'Create a file, or drop one here.'}</p>
    <div className="kind-grid"><KindButtons folder={folder} choose={choose} /></div>
    {dialog}
  </div>
}

export function FolderView({ node }: { node: Node }) {
  const workspace = useWorkspace()
  const { me } = workspace
  const input = useRef<HTMLInputElement>(null)
  const children = node.children ?? []
  const editable = node.access === 'edit'
  const people = children.find(child => child.name === peopleFile)
  const mayShare = !people && ownerOf(node.path) === me && node.name !== '/'
  return <section className="folder" {...dropTarget(node, workspace)}>
    <div className="toolbar">
      {editable && <>
        <NewItem folder={node} />
        <button type="button" onClick={() => input.current?.click()}><Icon name="upload" />Upload</button>
        <input ref={input} type="file" multiple hidden onChange={event => {
          void uploadAll([...event.target.files ?? []], node, workspace)
          event.target.value = ''
        }} />
      </>}
      {people && <a className="button" href={hrefOf(people.path, me)}><Icon name="people" />People</a>}
      {mayShare && <button type="button" onClick={() => {void createPeople(node, workspace)}}><Icon name="people" />Share</button>}
    </div>
    {children.length === 0 && editable && <Empty folder={node} />}
    {children.length === 0 && !editable && <p className="empty">Nothing here is shared with you.</p>}
    {children.length > 0 && <table className="files">
      <thead><tr>
        <th scope="col">Name</th><th scope="col" className="wide">Type</th><th scope="col">Sharing</th>
        <th scope="col" className="wide number">Size</th><th scope="col" className="wide number">Changed</th><th scope="col"><span className="hidden">Actions</span></th>
      </tr></thead>
      <tbody>{children.map(child => <Row key={child.path} node={child} folder={node} />)}</tbody>
    </table>}
  </section>
}
