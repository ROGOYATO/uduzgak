import { useEffect, useRef, useState } from 'react'
import type { Node } from './api'
import { useStored } from './hooks'
import { Icon, KindIcon } from './icons'
import { dropTarget, NewItem, useCreate } from './items'
import { hrefOf } from './paths'
import { Name } from './ui'
import { flatten, ownerOf, useWorkspace } from './workspace'

function Entry({ node, path, closed, toggle }: { node: Node; path: string; closed: Set<string>; toggle: (path: string) => void }) {
  const workspace = useWorkspace()
  const { choose, field } = useCreate(node)
  const folder = node.kind === 'folder'
  const children = node.children ?? []
  const expanded = folder && !closed.has(node.path)
  const from = workspace.root.children?.includes(node) && ownerOf(node.path) !== workspace.me ? ownerOf(node.path) : undefined
  return <li>
    <div className="tree-row" {...(folder ? dropTarget(node, workspace) : {})}>
      {children.length > 0 ? <button type="button" className="quiet twist" aria-expanded={expanded} aria-label={'Contents of ' + node.name}
        onClick={() => toggle(node.path)}><Icon name="chevron" /></button> : <span className="twist" />}
      <a href={hrefOf(node.path, workspace.me)} aria-current={node.path === path ? 'page' : undefined} title={node.name}>
        <KindIcon kind={node.kind} /><Name>{node.name}</Name>
        {(from || node.sharedWith) ? <span className="tree-shared" title={from ? 'From ' + from : 'Shared'}><Icon name="people" /></span> : null}
      </a>
      {folder && node.access === 'edit' && <NewItem folder={node} compact choose={kind => {
        if (!expanded) {toggle(node.path)}
        choose(kind)
      }} />}
    </div>
    {expanded && (children.length > 0 || field) && <ul>{field && <li className="tree-new">{field}</li>}{children.map(child =>
      <Entry key={child.path} node={child} path={path} closed={closed} toggle={toggle} />)}</ul>}
  </li>
}

function Results({ query }: { query: string }) {
  const { root, me } = useWorkspace()
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const found = flatten(root).filter(node => words.every(word => node.name.toLowerCase().includes(word)))
  if (!found.length) {return <p className="tree-empty" role="status">No names match “{query}”.</p>}
  return <ul className="tree">{found.slice(0, 50).map(node => <li key={node.path}>
    <div className="tree-row"><a href={hrefOf(node.path, me)}>
      <KindIcon kind={node.kind} /><Name>{node.name}</Name><small>{node.path.split('/').slice(1, -1).join('/')}</small>
    </a></div>
  </li>)}</ul>
}

export function Sidebar({ path, open, close, signOut }: { path: string; open: boolean; close: () => void; signOut: () => void }) {
  const { root, me } = useWorkspace()
  const { choose, field } = useCreate(root)
  const [query, setQuery] = useState('')
  const [stored, setStored] = useStored('uduzgak.closed.' + me)
  const closed = new Set(stored.split('\n'))
  const search = useRef<HTMLInputElement>(null)
  const sidebar = useRef<HTMLElement>(null)

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if (event.key === 'k' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault()
        search.current?.focus()
        search.current?.select()
      }
    }
    window.addEventListener('keydown', focusSearch)
    return () => window.removeEventListener('keydown', focusSearch)
  }, [])

  useEffect(() => {
    if (open) {sidebar.current?.querySelector('a')?.focus()}
  }, [open])

  function toggle(target: string) {
    if (!closed.delete(target)) {closed.add(target)}
    setStored([...closed].join('\n'))
  }

  return <>
    {open && <button type="button" className="shade" aria-label="Close files" onClick={close} />}
    <aside className="sidebar" data-open={open} ref={sidebar} onKeyDown={event => {if (event.key === 'Escape') {close()}}}>
      <a className="brand" href="#/"><span className="slash">/</span>uduzgak</a>
      <label className="search">
        <Icon name="search" />
        <input type="search" ref={search} value={query} placeholder="Find a file" aria-label="Find a file" aria-keyshortcuts="Control+K Meta+K"
          onChange={event => setQuery(event.target.value)}
          onKeyDown={event => {if (event.key === 'Escape') {setQuery('')}}} />
      </label>
      <nav aria-label="Files">
        {query.trim() ? <Results query={query.trim()} /> : <ul className="tree">
          <li>
            <div className="tree-row root-row">
              <a href="#/" aria-current={path === me ? 'page' : undefined} aria-label="Root folder"><span className="slash">/</span></a>
              <NewItem folder={root} compact choose={choose} />
            </div>
            <ul>{field && <li className="tree-new">{field}</li>}{root.children?.map(child => <Entry key={child.path} node={child} path={path} closed={closed} toggle={toggle} />)}</ul>
          </li>
        </ul>}
      </nav>
      <footer><span title={me}>{me}</span><button type="button" className="quiet" onClick={signOut}>Sign out</button></footer>
    </aside>
  </>
}
