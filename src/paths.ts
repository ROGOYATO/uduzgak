import { useSyncExternalStore } from 'react'

/**
 * Addresses look like the folders themselves:
 *   #/Robot project/Tasks.list        in your own home folder
 *   #/@ada/Robot project/Tasks.list   in someone else's
 */
export function hrefOf(path: string, me: string) {
  const [home, ...rest] = path.split('/')
  const names = rest.map(name => encodeURIComponent(name))
  return '#/' + (home === me ? names : ['@' + home, ...names]).join('/')
}

export function pathOf(hash: string, me: string) {
  const names = hash.replace(/^#\/?/, '').split('/').filter(Boolean)
  // An own folder that starts with "@" arrives encoded, so only a literal one names a home.
  const home = names[0]?.startsWith('@') ? names.shift()?.slice(1) ?? me : me
  try {return [home, ...names.map(decodeURIComponent)].join('/')}
  catch {return me}
}

function subscribe(listener: () => void) {
  window.addEventListener('hashchange', listener)
  return () => window.removeEventListener('hashchange', listener)
}

export function useHash() {
  return useSyncExternalStore(subscribe, () => location.hash)
}

export function parentOf(path: string) {
  return path.slice(0, path.lastIndexOf('/'))
}
