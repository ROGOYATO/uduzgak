import { extensions, peopleFile, portableFolderName, portableName } from '../shared/file-kinds.mjs'
import type { Access, Node } from './api'

export const kindNames: Record<Node['kind'], string> = {
  folder: 'Folder', list: 'Task list', chat: 'Chat', note: 'Note', doc: 'Document', people: 'People', server: 'Server', folders: 'Connected folders', file: 'File',
}

export const accessNames: Record<Access, string> = { edit: 'Can edit', view: 'Can view', none: 'No access' }

/** What someone can create in a folder. */
export const creatable = [
  { kind: 'folder', extension: '', hint: 'Keeps items together' },
  { kind: 'list', extension: extensions.list, hint: 'Tasks, as a list, board or calendar' },
  { kind: 'chat', extension: extensions.chat, hint: 'Messages, files and calls' },
  { kind: 'note', extension: extensions.note, hint: 'Plain text' },
  { kind: 'doc', extension: extensions.doc, hint: 'Text with headings and lists' },
  { kind: 'people', extension: extensions.people, hint: 'Shares this folder' },
] as const

export type CreatableKind = typeof creatable[number]['kind']

/** What the root folder offers besides files. */
export type NewKind = CreatableKind | 'connect' | 'server' | 'embed'

export function fileName(kind: CreatableKind, title: string) {
  if (kind === 'people') {return peopleFile}
  return kind === 'folder' ? portableFolderName(title) : portableName(title, extensions[kind])
}
