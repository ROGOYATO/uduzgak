import { demoUsers } from '../shared/demo-users.mjs'
import { peopleFile } from '../shared/file-kinds.mjs'
import { serializeTasks } from '../shared/task-list.mjs'
import { messagesFile, serializeMessages } from '../server/chats.mjs'
import { serializeRules } from '../server/people.mjs'

const [ada, bob, cem] = demoUsers.map(user => user.username)

function dayFromNow(days) {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
}

/** Gives two demo users a server, and Ada a shared folder that uses every file type and sharing setting. */
export function addDemoFiles(addServer) {
  const servers = new Map([ada, bob].map(username => [username, addServer(username)]))
  const { disk, served, addFolderId } = servers.get(ada)
  const now = Date.now()
  const project = [ada, 'Robot project']
  disk.ensureFolder([...project, 'Hardware'])
  disk.ensureFolder([...project, 'General.chat'])
  const files = [
    [[...project, peopleFile], serializeRules({
      people: new Map([[bob, 'edit'], [cem, 'view']]),
      shares: new Map([['Budget.note', 'none'], ['Plan.md', 'view']]),
    })],
    [[...project, 'Tasks.list'], serializeTasks([
      { title: 'Order motors', status: 'doing', priority: 'high', assignee: bob, due: dayFromNow(2), note: 'Ask for the 12 V version.' },
      { title: 'Test the battery', assignee: ada, due: dayFromNow(5) },
      { title: 'Print the wheels', priority: 'low' },
      { title: 'Pick a frame', status: 'done', assignee: ada },
    ])],
    [[...project, 'General.chat', messagesFile], serializeMessages([
      { id: 1, author: ada, created: now - 120_000, message: 'The plan is in Plan.md, next to this chat.' },
      { id: 2, author: bob, created: now - 60_000, message: 'Thanks. I will order the motors today.' },
    ])],
    [[...project, 'Plan.md'], '# Plan\n\nBuild one working prototype, then measure.\n\n## Steps\n\n1. Order the parts\n2. Put the frame together\n3. Drive it across the room\n'],
    [[...project, 'Budget.note'], 'Only Ada sees this file. People.people sets it to Private.\n'],
    [[...project, 'Hardware', 'Parts.list'], serializeTasks([{ title: 'Two wheels' }, { title: 'Camera' }])],
    [[ada, 'Groceries.list'], serializeTasks([{ title: 'Coffee' }, { title: 'Bread' }])],
    [[bob, 'Ideas.note'], 'Nobody else sees this, because no folder above it is shared.\n'],
  ]
  for (const [path, content] of files) {servers.get(path[0]).disk.create(path, content)}
  served.offer('Robot project', addFolderId())
}
