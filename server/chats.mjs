/** A chat is a folder: one JSON message per line in this file, attachments beside it. */
export const messagesFile = 'messages.jsonl'
const pageSize = 60

function parseMessages(text) {
  const posts = []
  for (const line of text.split('\n')) {
    if (!line) {continue}
    try {
      const post = JSON.parse(line)
      if (Number.isSafeInteger(post.id)) {posts.push(post)}
    } catch { /* A crash can leave one partial line. */ }
  }
  return posts
}

export function serializeMessages(posts) {
  return posts.map(post => JSON.stringify(post) + '\n').join('')
}

export function createChats(disk) {
  const cache = new Map()

  function messages(path) {
    const file = [...path, messagesFile]
    const { size, modified } = disk.stat(file)
    const key = path.join('/')
    const cached = cache.get(key)
    if (cached?.size === size && cached.modified === modified) {return cached.posts}
    if (cache.size >= 100) {cache.clear()}
    const posts = parseMessages(disk.read(file).toString())
    cache.set(key, { size, modified, posts })
    return posts
  }

  return {
    create(path) {
      disk.makeFolder(path)
      disk.write([...path, messagesFile], '')
    },
    page(path, before = Number.MAX_SAFE_INTEGER) {
      const older = messages(path).filter(post => post.id < before)
      return { messages: older.slice(-pageSize), more: older.length > pageSize }
    },
    post(path, author, content) {
      const post = { id: (messages(path).at(-1)?.id ?? 0) + 1, author, created: Date.now(), ...content }
      // Starting a new line keeps a partial write from swallowing this message.
      disk.append([...path, messagesFile], '\n' + JSON.stringify(post))
      return post
    },
  }
}
