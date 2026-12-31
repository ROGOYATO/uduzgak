import { useEffect, useRef, useState } from 'react'
import { change, download, read, upload } from './api'
import type { Message, Node } from './api'
import { isImage, Preview } from './FileView'
import { fileSize, sentAt } from './format'
import { useLive } from './hooks'
import { Icon } from './icons'
import { Meet } from './Meet'
import { Notice } from './ui'
import { useWorkspace } from './workspace'

const groupWithin = 5 * 60_000

function Post({ post, previous, chat }: { post: Message; previous?: Message; chat: string }) {
  const { me, perform } = useWorkspace()
  const continues = previous?.author === post.author && post.created - previous.created < groupWithin
  const file = post.filename
  return <li data-mine={post.author === me} data-continues={continues}>
    {!continues && <p className="byline"><strong>{post.author}</strong> <time dateTime={new Date(post.created).toISOString()}>{sentAt(post.created)}</time></p>}
    {post.message && <p className="message">{post.message}</p>}
    {file && <>
      {isImage(file) && <Preview path={chat + '/' + file} />}
      <button type="button" className="attachment" onClick={() => {void perform(() => download(chat + '/' + file))}}>
        <Icon name="download" />{file}<small>{fileSize(post.size ?? 0)}</small>
      </button>
    </>}
  </li>
}

interface History { messages: Array<Message>; more: boolean }

/** Keeps the messages loaded so far, unless more arrived than one page can bridge. */
function join(known: History, page: History): History {
  const first = page.messages[0]?.id
  const last = known.messages.at(-1)?.id
  if (first === undefined || last === undefined || first > last + 1) {return page}
  return { messages: [...known.messages.filter(post => post.id < first), ...page.messages], more: known.more }
}

export function ChatView({ node }: { node: Node }) {
  const { me, perform } = useWorkspace()
  const history = useRef<History>({ messages: [], more: false })
  const { data, error, reload, set } = useLive(async () => {
    const { messages, more, meeting } = await read('chat', node.path)
    history.current = join(history.current, { messages, more })
    return { ...history.current, meeting }
  }, 2)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const atEnd = useRef(true)
  const editable = node.access === 'edit'
  const posts = data?.messages ?? []
  const ready = data !== undefined

  // New messages and images that finish loading keep the end in view, unless someone scrolled up.
  useEffect(() => {
    const element = log.current
    if (!ready || !element) {return}
    const observer = new ResizeObserver(() => {
      if (atEnd.current) {element.scrollTop = element.scrollHeight}
    })
    observer.observe(element)
    for (const child of element.children) {observer.observe(child)}
    return () => observer.disconnect()
  }, [ready])

  async function loadOlder() {
    const oldest = posts[0]?.id
    if (!oldest || !log.current || !data) {return}
    const height = log.current.scrollHeight
    atEnd.current = false
    await perform(async () => {
      const page = await read('chat', node.path, 'before=' + oldest)
      history.current = { messages: [...page.messages, ...history.current.messages], more: page.more }
      set({ ...history.current, meeting: data.meeting })
    })
    requestAnimationFrame(() => {if (log.current) {log.current.scrollTop += log.current.scrollHeight - height}})
  }

  async function send() {
    const message = text.trim()
    if (!message || busy) {return}
    setBusy(true)
    atEnd.current = true
    if (await perform(() => change('chat', node.path, { message }))) {
      setText('')
      await reload()
    }
    setBusy(false)
  }

  async function attach(files: Array<File>) {
    setBusy(true)
    atEnd.current = true
    for (const file of files) {
      if (!await perform(() => upload('chat', node.path, file))) {break}
    }
    await reload()
    setBusy(false)
  }

  if (error && !data) {return <Notice alert>{error}</Notice>}
  if (!data) {return null}
  return <div className="chat">
    {editable && <Meet path={node.path} name={node.name} me={me} attendance={data.meeting} />}
    {error && <Notice alert>{error}</Notice>}
    <div className="log" ref={log} tabIndex={0} role="log" aria-label="Messages" onScroll={event => {
      const { scrollHeight, scrollTop, clientHeight } = event.currentTarget
      atEnd.current = scrollHeight - scrollTop - clientHeight < 60
    }}>
      <div>
        {data.more && <button type="button" className="older" onClick={() => {void loadOlder()}}>Show older messages</button>}
        {!posts.length && <p className="empty">No messages yet.</p>}
        <ol>{posts.map((post, index) => <Post key={post.id} post={post} previous={posts[index - 1]} chat={node.path} />)}</ol>
      </div>
    </div>
    {editable ? <form className="composer box" onSubmit={event => {
      event.preventDefault()
      void send()
    }}>
      <button type="button" className="quiet square" aria-label="Attach files" title="Attach files" disabled={busy} onClick={() => input.current?.click()}><Icon name="attach" /></button>
      <input ref={input} type="file" multiple hidden onChange={event => {
        void attach([...event.target.files ?? []])
        event.target.value = ''
      }} />
      <textarea aria-label="Message" placeholder="Write a message" rows={1} maxLength={4000} value={text} onChange={event => setText(event.target.value)}
        onKeyDown={event => {
          if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) {return}
          event.preventDefault()
          void send()
        }} />
      <button type="submit" className="primary" disabled={busy || !text.trim()}>Send</button>
    </form> : <p className="hint">You can read this chat, but not write in it.</p>}
  </div>
}
