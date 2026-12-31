import { useRef } from 'react'
import { ownerOf } from './api'
import { problemNames } from './ClosedFolder'
import { saveConnected } from './connections'
import { Icon, KindIcon } from './icons'
import { ItemMenu, loadConnected } from './items'
import { hrefOf } from './paths'
import { Name } from './ui'
import { isConnected, useWorkspace } from './workspace'

/** The folders of others in your root folder, and taking that list to another device. */
export function FoldersView() {
  const workspace = useWorkspace()
  const { me, home, root } = workspace
  const input = useRef<HTMLInputElement>(null)
  const folders = root.children?.filter(node => isConnected(node, workspace)) ?? []
  return <div className="people">
    <section aria-labelledby="folders-title">
      <h2 id="folders-title">Folders you connected to</h2>
      <p>This list is kept in this browser. To have the same folders on another device, download it here and load it there.</p>
      <div className="toolbar">
        <button type="button" onClick={() => saveConnected(me)}><Icon name="download" />Download</button>
        <button type="button" onClick={() => input.current?.click()}><Icon name="upload" />Load a list</button>
        <input ref={input} type="file" accept=".folders" hidden onChange={event => {
          const [file] = event.target.files ?? []
          if (file) {void loadConnected(file, workspace)}
          event.target.value = ''
        }} />
      </div>
      <ul className="settings">
        {folders.map(node => <li key={node.id} data-item>
          <a className="person file" href={hrefOf(node.path, home)}><KindIcon kind="folder" /><Name>{node.name}</Name></a>
          <span>{node.problem ? problemNames[node.problem] : 'From ' + ownerOf(node.path)}</span>
          {node.name !== node.id && <code>{node.id}</code>}
          <ItemMenu node={node} rename={() => undefined} />
        </li>)}
      </ul>
      <p className="hint">The list opens nothing by itself. Each folder still decides who gets in.</p>
    </section>
  </div>
}
