/** The extension decides what a file is. Everything else is an ordinary upload. */
export const extensions = { list: '.list', chat: '.chat', note: '.note', doc: '.md', people: '.people', server: '.server', folders: '.folders' }

/** Who may open a folder, and what it shares, is written in this file inside it. */
export const peopleFile = 'People.people'

export function kindOf(name) {
  const lower = name.toLowerCase()
  for (const [kind, extension] of Object.entries(extensions)) {
    if (lower.endsWith(extension) && lower.length > extension.length) {return kind}
  }
  return 'file'
}

export function splitName(name) {
  const kind = kindOf(name)
  const at = kind === 'file' ? name.length : name.length - extensions[kind].length
  return { stem: name.slice(0, at), extension: name.slice(at) }
}

/** Names must be safe on Linux, macOS and Windows. A leading dot marks private server files. */
export function validName(name) {
  return typeof name === 'string' && name !== '' && name.trim() === name &&
    !name.startsWith('.') && !name.endsWith('.') &&
    !/[\p{C}\\/:*?"<>|]/u.test(name) && new TextEncoder().encode(name).length <= 200
}

/** Adds a number before the extension until the name is free: "Plan 2.md". */
export function freeName(name, isTaken) {
  if (!isTaken(name)) {return name}
  let { stem, extension } = splitName(name)
  const dot = stem.lastIndexOf('.')
  if (!extension && dot > 0) {[stem, extension] = [stem.slice(0, dot), stem.slice(dot)]}
  let n = 2
  while (isTaken(stem + ' ' + n + extension)) {n++}
  return stem + ' ' + n + extension
}

/** Turns any title into a valid name. Pass the extension of a special file separately. */
export function portableName(title, extension = '') {
  const stem = title.replaceAll(/[\p{C}\\/:*?"<>|]/gu, '-').replaceAll(/^[.\s]+|[.\s]+$/g, '')
  // Forty characters of any script fit the byte limit. Keep the extension of ordinary uploads.
  const dot = extension ? -1 : stem.lastIndexOf('.')
  const suffix = dot > 0 && stem.length - dot <= 12 ? stem.slice(dot) : ''
  const short = Array.from(stem.slice(0, stem.length - suffix.length)).slice(0, 40).join('').trim()
  for (const name of [stem + extension, short + suffix + extension]) {
    if (stem && validName(name)) {return name}
  }
  return 'Untitled' + extension
}

export function portableFolderName(title) {
  const name = portableName(title)
  return kindOf(name) === 'file' ? name : name.replaceAll('.', '-')
}

/** Uploads cannot pose as access rules, server settings or chat history. */
export function portableUploadName(name) {
  const portable = portableName(name)
  return ['people', 'chat', 'server', 'folders'].includes(kindOf(portable)) ? portable + '.txt' : portable
}
