import { useEffect, useState } from 'react'
import { download, readFile } from './api'
import type { Node } from './api'
import { fileSize } from './format'
import { messageOf } from './hooks'
import { Icon } from './icons'
import { Notice } from './ui'
import { useWorkspace } from './workspace'

const types = new Map(Object.entries({
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime',
  txt: 'text/plain', csv: 'text/plain', json: 'text/plain', log: 'text/plain', yml: 'text/plain', yaml: 'text/plain',
}))
const maxText = 1_048_576

function typeOf(name: string) {
  return types.get(name.split('.').at(-1)?.toLowerCase() ?? '')
}

export function isImage(name: string) {
  return typeOf(name)?.startsWith('image/') ?? false
}

/** Shows images, sound, video and plain text. Other types return nothing. */
export function Preview({ path, size = 0 }: { path: string; size?: number }) {
  const [content, setContent] = useState<{ url?: string; text?: string }>()
  const [error, setError] = useState<string>()
  const type = typeOf(path)
  const name = path.split('/').at(-1) ?? ''
  const wanted = type && (!type.startsWith('text/') || size <= maxText)
  useEffect(() => {
    if (!wanted) {return}
    let url = ''
    let gone = false
    void readFile(path, type).then(async blob => {
      const text = type.startsWith('text/') ? await blob.text() : undefined
      if (gone) {return}
      if (text === undefined) {url = URL.createObjectURL(blob)}
      setContent({ url, text })
    }).catch((error_: unknown) => {if (!gone) {setError(messageOf(error_))}})
    return () => {
      gone = true
      if (url) {URL.revokeObjectURL(url)}
    }
  }, [path, type, wanted])
  if (error) {return <Notice alert>{error}</Notice>}
  if (!content || !type) {return null}
  if (content.text !== undefined) {return <pre className="plain">{content.text}</pre>}
  if (type.startsWith('image/')) {return <img src={content.url} alt={name} />}
  // Uploads carry no caption files.
  return type.startsWith('audio/') ? <audio controls src={content.url} aria-label={name} /> : <video controls src={content.url} aria-label={name} />
}

export function FileView({ node }: { node: Node }) {
  const { perform } = useWorkspace()
  return <div className="file-view">
    <div className="toolbar">
      <button type="button" onClick={() => {void perform(() => download(node.path))}}><Icon name="download" />Download</button>
      <span>{fileSize(node.size ?? 0)}</span>
    </div>
    <Preview path={node.path} size={node.size} />
    {!typeOf(node.name) && <p className="empty">There is no preview for this type of file.</p>}
  </div>
}
