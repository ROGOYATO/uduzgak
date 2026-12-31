import { createContext, use } from 'react'
import { ApiError, ownerOf } from './api'
import type { Node, Place } from './api'
import { hrefOf } from './paths'

export interface Workspace {
  me: string
  /** This computer can keep files without a separate server. */
  embed: boolean
  /** What is on all your servers, and the folders of others you connected to. */
  root: Node
  servers: Array<Place>
  /** Your first server, which addresses leave out. Empty when you have none. */
  home: string
  /** The server that keeps new items of the root folder. */
  target: string
  setTarget: (server: string) => void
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

export function open(path: string, home: string) {
  location.hash = hrefOf(path, home)
}

/** A folder of someone else in your root folder. */
export function isConnected(node: Node, { me, root }: Workspace) {
  return node.kind === 'folder' && Boolean(root.children?.includes(node)) && (node.problem !== undefined || ownerOf(node.path) !== me)
}

/** Where a folder really is. The root folder spans all your servers, so new items need one of them. */
export function placeOf(folder: Node, { target }: Workspace) {
  const place = folder.path || target
  if (!place) {throw new ApiError(400, 'You need a server for files of your own. Set one up from the root folder.')}
  return place
}

function rank(node: Node) {
  if (node.kind === 'folder') {return 0}
  return ['people', 'server', 'folders'].includes(node.kind) ? 2 : 1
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
