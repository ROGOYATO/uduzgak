/**
 * A .list file is a Markdown checklist:
 *
 *   - [ ] Order motors !high @ada due:2027-01-08
 *       Ask for the 12 V version.
 *   - [/] Test the battery
 *   - [x] Pick a frame
 *
 * Lines that are not tasks stay as they are.
 */
const taskLine = /^(\s*)[-*+] \[([ xX/])\] (.*\S)\s*$/
const tag = /^(.*\S)\s+(?:!(high|low)|@([a-z0-9][a-z0-9._-]{2,31})|due:(\d{4}-\d{2}-\d{2}))$/
const marks = { todo: ' ', doing: '/', done: 'x' }
const statusOf = { ' ': 'todo', '/': 'doing', x: 'done' }

export const maxTitle = 300
export const maxNote = 10_000

export function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {return false}
  const date = new Date(value + 'T00:00:00Z')
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

/** Reads "!high", "@name" and "due:2027-01-08" from the end of a title. */
export function readTitle(text) {
  const fields = {}
  let title = text
  for (;;) {
    const match = tag.exec(title)
    if (!match) {break}
    const [, rest, priority, assignee, due] = match
    if ((priority && fields.priority) || (assignee && fields.assignee) || (due && (fields.due || !validDate(due)))) {break}
    if (priority) {fields.priority = priority}
    if (assignee) {fields.assignee = assignee}
    if (due) {fields.due = due}
    title = rest
  }
  return { title, ...fields }
}

function writeTask({ title, status, priority, assignee, due, note }, indent = '') {
  const tags = [priority && '!' + priority, assignee && '@' + assignee, due && 'due:' + due].filter(Boolean)
  const lines = [indent + '- [' + marks[status] + '] ' + [title, ...tags].join(' ')]
  for (const line of note ? note.split('\n') : []) {
    // A checkbox inside a note must not turn into a task.
    lines.push(line.trim() ? indent + '    ' + line.replace(/^(\s*[-*+] )\[(?=[ xX/]\] )/, String.raw`$1\[`) : '')
  }
  return lines
}

function readNote(lines) {
  const width = Math.min(...lines.filter(line => line.trim()).map(line => line.search(/\S/)))
  return lines.map(line => line.slice(width).replace(/^(\s*[-*+] )\\\[/, '$1[')).join('\n')
}

/** Each task with the lines it occupies. IDs survive changes to anything but the title. */
function locate(lines) {
  const seen = new Map()
  const found = []
  for (let index = 0; index < lines.length; index++) {
    const match = taskLine.exec(lines[index])
    if (!match) {continue}
    const [, indent, mark, text] = match
    let end = index + 1
    for (let next = end; next < lines.length; next++) {
      if (!lines[next].trim()) {continue}
      if (lines[next].search(/\S/) <= indent.length || taskLine.test(lines[next])) {break}
      end = next + 1
    }
    const fields = readTitle(text)
    const nth = (seen.get(fields.title) ?? 0) + 1
    seen.set(fields.title, nth)
    const note = end > index + 1 ? readNote(lines.slice(index + 1, end)) : undefined
    found.push({ task: { id: nth + ':' + fields.title, status: statusOf[mark.toLowerCase()], ...fields, note }, indent, index, end })
    index = end - 1
  }
  return found
}

export function parseTasks(text) {
  return locate(text.split(/\r?\n/)).map(({ task }) => task)
}

export function serializeTasks(tasks) {
  return tasks.flatMap(task => writeTask({ status: 'todo', ...task })).map(line => line + '\n').join('')
}

/** Applies an edit and returns the new text. `find` returns undefined when the task is gone. */
export function editTasks(text, { add, id, changes, remove, before }) {
  const newline = text.includes('\r\n') ? '\r\n' : '\n'
  const lines = text.split(/\r?\n/)
  if (add) {
    while (lines.at(-1) === '') {lines.pop()}
    lines.push(...writeTask(add), '')
    return { text: lines.join(newline), index: locate(lines).length - 1 }
  }
  const found = locate(lines)
  const at = found.findIndex(entry => entry.task.id === id)
  if (at < 0) {return undefined}
  const { task, index, end, indent } = found[at]
  if (remove) {
    lines.splice(index, end - index)
    return { text: lines.join(newline) }
  }
  if (changes) {
    lines.splice(index, end - index, ...writeTask({ ...task, ...changes }, indent))
    return { text: lines.join(newline), index: at }
  }
  if (before === id) {return { text, index: at }}
  const target = before === null ? undefined : found.find(entry => entry.task.id === before)
  if (before !== null && !target) {return undefined}
  const block = lines.slice(index, end)
  const place = target ? target.index : found.at(-1).end
  lines.splice(place, 0, ...block)
  lines.splice(place <= index ? index + block.length : index, block.length)
  const order = locate(lines)
  const moved = place <= index ? place : place - block.length
  return { text: lines.join(newline), index: order.findIndex(entry => entry.index === moved) }
}
