export function validFolder<T>(value: T): boolean {
  if (value === undefined) {return true}
  if (typeof value !== 'string' || value.length > 240) {return false}
  const parts = value.split('/')
  return parts.length <= 6 && parts.every(name => name && name.trim() === name && name !== '.' && name !== '..')
}

export function inFolder<T extends { folder?: string }>(item: T, folder?: string): T {
  if (!validFolder(folder)) {throw new Error('Use up to six folder names separated by /')}
  const next = { ...item }
  if (folder) {next.folder = folder}
  else {delete next.folder}
  return next
}
