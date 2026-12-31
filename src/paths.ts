import { useSyncExternalStore } from 'react'
import { kindOf } from '../shared/file-kinds.mjs'

/**
 * Addresses look like the folders themselves:
 *   #/Robot project/Tasks.list              on your first server, "home"
 *   #/@K7F2-M9QX/Robot project/Tasks.list   on any other server
 */
export function hrefOf(path: string, home: string) {
  const [server, ...rest] = path.split('/')
  if (kindOf(server) === 'folders') {return '#/' + encodeURIComponent(server)}
  // A server by itself is a part of the root folder.
  if (!rest.length) {return '#/'}
  const names = rest.map(name => encodeURIComponent(name))
  return '#/' + (server === home ? names : ['@' + server, ...names]).join('/')
}

export function pathOf(hash: string, home: string) {
  const names = hash.replace(/^#\/?/, '').split('/').filter(Boolean)
  if (!names.length) {return ''}
  // An own folder that starts with "@" arrives encoded, so only a literal one names a server.
  const server = names[0].startsWith('@') ? names.shift()?.slice(1) ?? home : home
  try {
    const decoded = names.map(name => decodeURIComponent(name))
    if (!decoded.length) {return ''}
    return decoded.length === 1 && server === home && kindOf(decoded[0]) === 'folders' ? decoded[0] : [server, ...decoded].join('/')
  } catch {return ''}
}

function subscribe(listener: () => void) {
  window.addEventListener('hashchange', listener)
  return () => window.removeEventListener('hashchange', listener)
}

export function useHash() {
  return useSyncExternalStore(subscribe, () => location.hash)
}

/** For an item in the root folder this is its server. */
export function parentOf(path: string) {
  return path.slice(0, path.lastIndexOf('/'))
}
