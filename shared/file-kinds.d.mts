export type FileKind = 'list' | 'chat' | 'note' | 'doc' | 'people' | 'server' | 'folders' | 'file'
export const extensions: Record<Exclude<FileKind, 'file'>, string>
export const peopleFile: string
export function kindOf(name: string): FileKind
export function splitName(name: string): { stem: string; extension: string }
export function validName(name: unknown): name is string
export function freeName(name: string, isTaken: (name: string) => boolean): string
export function portableName(title: string, extension?: string): string
export function portableFolderName(title: string): string
export function portableUploadName(name: string): string
