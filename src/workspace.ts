import { createContext, use } from 'react'
import type { Node } from './api'
import { hrefOf } from './paths'

export interface Workspace {
  me: string
  /** Your home folder, with the folders shared with you among its children. */
  root: Node
  refresh: () => Promise<void>
  /** Runs a change, refreshes the tree and shows a message if it fails. */
  perform: <Result>(change: () => Promise<Result>) => Promise<boolean>
  /** Turns the name in the path at the top into a field, once this item is open. */
  rename: (path: string) => void
  notify: (text: string, undo?: () => Promise<object>) => void
}

export const WorkspaceContext = createContext<Workspace | null>(null)

export function useWorkspace() {
  const workspace = use(WorkspaceContext)
  if (!workspace) {throw new Error('Missing workspace')}
  return workspace
}

export function open(path: string, me: string) {
  location.hash = hrefOf(path, me)
}

export function ownerOf(path: string) {
  return path.split('/')[0]
}

function rank(node: Node) {
  if (node.kind === 'folder') {return 0}
  return node.kind === 'people' ? 2 : 1
}

function compare(a: Node, b: Node) {
  return rank(a) - rank(b) || a.name.localeCompare(b.name, undefined, { numeric: true })
}

/** Adds paths, which the server leaves out, and puts folders first. */
export function arrange(children: Array<Node>, parent: string): Array<Node> {
  return children.map(node => {
    const path = node.path ?? parent + '/' + node.name
    return { ...node, path, children: node.children && arrange(node.children, path) }
  }).sort(compare)
}

export function findNode(root: Node, path: string): Node | undefined {
  if (root.path === path) {return root}
  const next = root.children?.find(child => path === child.path || path.startsWith(child.path + '/'))
  return next && findNode(next, path)
}

export function flatten(node: Node): Array<Node> {
  return (node.children ?? []).flatMap(child => [child, ...flatten(child)])
}

/** The folders from "/" down to this item, then the item. */
export function trailTo(root: Node, path: string): Array<Node> {
  if (root.path === path) {return [root]}
  const next = root.children?.find(child => path === child.path || path.startsWith(child.path + '/'))
  return next ? [root, ...trailTo(next, path)] : [root]
}
