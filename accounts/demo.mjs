import { readdirSync, readFileSync } from 'node:fs'
import { kindOf } from '../shared/file-kinds.mjs'

/** Raise this after changing the files in demo/, so people who tried an earlier demo get the new one. */
export const demoVersion = 2

const source = new URL('demo/', import.meta.url)

/** Shared folders, and who has them in the root folder from the start. The password of the second one is robots-2027. */
const shared = [
  { place: ['demo-ada', 'My files', 'Robot project'], connected: ['demo-bob', 'demo-cem', 'demo-dia'] },
  { place: ['demo-ada', 'Lab', 'Competition'], connected: ['demo-bob', 'demo-dia'],
    settings: { password: '-rxHHVl3_g9l-gZHE0jb4Q.PFrAHeZQ8JOmx74Ks8a6zFSBM-0E2l8XXipHJiuie862NAvHMifgdK4WS_SRitHcXTQBm9JoWle18s30Ax0lwQ', gives: 'view' } },
  { place: ['demo-bob', 'My files', 'Band'], connected: ['demo-ada', 'demo-cem'] },
]

/** Dates in the files count from today: {{day 2}} is a date, {{ago 90}} a moment that many minutes back. */
function fill(text) {
  return text.replaceAll(/\{\{(day|ago) (-?\d+)\}\}/g, (_, unit, count) => unit === 'day'
    ? new Date(Date.now() + count * 86_400_000).toISOString().slice(0, 10) : String(Date.now() - count * 60_000))
}

function copy(disk, from, to) {
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const path = [...to, entry.name]
    const file = new URL(encodeURIComponent(entry.name), from)
    if (entry.isDirectory()) {
      disk.ensureFolder(path)
      copy(disk, new URL(file.href + '/'), path)
    } else {
      const data = readFileSync(file)
      disk.create(path, kindOf(entry.name) === 'file' && !entry.name.endsWith('.jsonl') ? data : fill(data.toString()))
    }
  }
}

/** Sets up what is in demo/<username>/<server>/, and returns the folders each demo user is connected to. */
export function addDemoFiles(addServer) {
  const servers = new Map()
  // The first server is the one new files go to, so "My files" comes before the others.
  for (const { place: [username, name] } of shared) {
    const server = addServer(username, name)
    copy(server.disk, new URL(username + '/' + encodeURIComponent(name) + '/', source), [username])
    servers.set(username + '/' + name, server)
  }
  return shared.flatMap(({ place: [username, name, folder], connected, settings }) => {
    const { served, addFolderId } = servers.get(username + '/' + name)
    const id = addFolderId()
    served.offer(folder, id, settings)
    return connected.map(person => ({ person, id }))
  })
}
