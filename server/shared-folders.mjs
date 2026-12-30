import { rmSync } from 'node:fs'
import { randomBytes, randomUUID } from 'node:crypto'

function reject(status) {
  throw Object.assign(new Error('Folder access denied'), { status })
}

// Local shortcut positions never participate in this tree.
export function sharedFolders(db, path, configured, createTeam) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS shared_folders (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, owner TEXT NOT NULL REFERENCES users(username), parent TEXT
    );
    CREATE TABLE IF NOT EXISTS publications (
      owner TEXT REFERENCES users(username), request TEXT, digest TEXT NOT NULL,
      folder TEXT NOT NULL REFERENCES shared_folders(id), PRIMARY KEY(owner, request)
    );
    CREATE TABLE IF NOT EXISTS folder_access (
      folder TEXT REFERENCES shared_folders(id), username TEXT REFERENCES users(username),
      access INTEGER, invite INTEGER, blocked INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(folder, username)
    );
    CREATE TABLE IF NOT EXISTS join_requests (
      folder TEXT REFERENCES shared_folders(id), username TEXT REFERENCES users(username), PRIMARY KEY(folder,username)
    );
    CREATE INDEX IF NOT EXISTS folder_owner ON shared_folders(owner);
  `)
  const services = new Map()
  const roots = new Map(configured.map(team => [team.info.id, team]))
  const folder = db.prepare('SELECT * FROM shared_folders WHERE id=?')
  const rule = db.prepare('SELECT access, invite, blocked FROM folder_access WHERE folder=? AND username=?')
  const membership = db.prepare('SELECT 1 FROM memberships WHERE team=? AND username=?')

  function lineage(id) {
    const rows = []
    while (id) {
      const root = roots.get(id)
      if (root) {rows.unshift(root.info); break}
      const row = folder.get(id)
      if (!row || rows.length >= 6) {return []}
      rows.unshift(row)
      id = row.parent
    }
    return rows
  }

  function resolve(rows, username) {
    let source
    let invite = false
    for (const row of rows) {
      if (!row.owner) {
        if (membership.get(row.id, username)) {source = row.id}
        continue
      }
      if (row.owner === username) {source = row.id; invite = true; continue}
      const entry = rule.get(row.id, username)
      if (entry?.blocked) {return { blocked: row.id }}
      if (entry?.access === 1) {source = row.id; invite = false}
      if (source && entry && entry.invite !== null) {invite = Boolean(entry.invite)}
    }
    return { source, invite }
  }

  function create(user, name, parent) {
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 80 ||
        /[\p{C}/]/u.test(name) || ['.', '..'].includes(name.trim())) {reject(400)}
    if (parent) {
      if (typeof parent !== 'string') {reject(400)}
      const rows = lineage(parent)
      if (!resolve(rows, user).source || (rows.at(-1).owner && rows.at(-1).owner !== user)) {reject(403)}
      if (rows.length >= 6) {reject(400)}
    }
    if (db.prepare('SELECT count(*) AS n FROM shared_folders WHERE owner=?').get(user).n >= 100) {reject(409)}
    const id = randomUUID()
    db.prepare('INSERT INTO shared_folders VALUES (?,?,?,?)').run(id, name.trim(), user, parent || null)
    return id
  }

  function publish(user, batch) {
    const existing = db.prepare('SELECT folder,digest FROM publications WHERE owner=? AND request=?').get(user, batch.request)
    if (existing) {
      if (existing.digest !== batch.digest) {reject(409)}
      return existing.folder
    }
    const ids = []
    // Only the final accounts commit makes the new databases reachable.
    db.exec('BEGIN IMMEDIATE')
    try {
      for (const entry of batch.folders) {
        const id = create(user, entry.name, entry.parent === null ? null : ids[entry.parent])
        ids.push(id)
        if (entry.items.length) {
          const service = open(id, user).content()
          try {service.seed(user, entry.items)} finally {service.close(); services.delete(id)}
        }
      }
      db.prepare('INSERT INTO publications VALUES (?,?,?,?)').run(user, batch.request, batch.digest, ids[0])
      db.exec('COMMIT')
      return ids[0]
    } catch (error) {
      db.exec('ROLLBACK')
      for (const id of ids) {rmSync(path + '.' + id, { force: true })}
      throw error
    }
  }

  function list(user) {
    const joined = db.prepare('SELECT team FROM memberships WHERE username=? ORDER BY rowid').all(user)
      .flatMap(row => roots.get(row.team)?.info ?? [])
    const visible = new Set(joined.map(item => item.id))
    for (const row of db.prepare('SELECT * FROM shared_folders ORDER BY rowid').iterate()) {
      if (!resolve(lineage(row.id), user).source) {continue}
      visible.add(row.id)
      joined.push({ id: row.id, name: row.name, owner: row.owner, parent: visible.has(row.parent) ? row.parent : undefined })
    }
    return joined
  }

  function request(user, id) {
    if (typeof id !== 'string' || !folder.get(id)) {reject(404)}
    const target = resolve(lineage(id), user)
    if (target.blocked || target.source) {reject(409)}
    db.prepare('INSERT OR IGNORE INTO join_requests VALUES (?,?)').run(id, user)
  }

  function directory(rows, user) {
    const current = rows.at(-1)
    const names = new Set()
    for (const row of rows) {
      if (row.owner) {
        names.add(row.owner)
        for (const entry of db.prepare('SELECT username FROM folder_access WHERE folder=?').iterate(row.id)) {names.add(entry.username)}
      } else {
        for (const entry of db.prepare('SELECT username FROM memberships WHERE team=?').iterate(row.id)) {names.add(entry.username)}
      }
    }
    const members = []
    for (const username of [...names].sort((a,b) => a.localeCompare(b))) {
      const { source, invite, blocked } = resolve(rows, username)
      if (source || (blocked === current.id && user === current.owner)) {
        members.push({ username, inherited: Boolean(source && source !== current.id), invite: Boolean(invite), blocked: Boolean(blocked) })
      }
    }
    if (resolve(rows, user).invite) {
      for (const { username } of db.prepare('SELECT username FROM join_requests WHERE folder=?').iterate(current.id)) {
        const target = resolve(rows, username)
        if (!target.source && !target.blocked) {
          members.push({ username, inherited: false, invite: false, blocked: false, pending: true })
        }
      }
    }
    const identity = db.prepare('SELECT id FROM account_ids WHERE username=?')
    return members.map(member => ({ ...member, id: identity.get(member.username).id }))
  }

  function change(rows, user, input) {
    const { id, owner } = rows.at(-1)
    const value = typeof input.username === 'string' ? input.username.trim().toLowerCase() : ''
    const username = db.prepare('SELECT username FROM account_ids WHERE id=?').get(value)?.username ?? value
    const caller = resolve(rows, user)
    if (!owner || !caller.source || !caller.invite || username === owner ||
        (user !== owner && !['add','approve','reject'].includes(input.action))) {reject(403)}
    if (!db.prepare('SELECT 1 FROM users WHERE username=?').get(username)) {reject(404)}
    const target = resolve(rows, username)
    const removeRequest = db.prepare('DELETE FROM join_requests WHERE folder=? AND username=?')
    if (input.action === 'reject') {
      if (!removeRequest.run(id, username).changes) {reject(404)}
      return
    }
    if (input.action === 'approve' && !db.prepare('SELECT 1 FROM join_requests WHERE folder=? AND username=?').get(id, username)) {reject(404)}
    if (input.action === 'add' || input.action === 'approve') {
      if (target.source || target.blocked) {reject(409)}
      db.prepare('INSERT OR REPLACE INTO folder_access VALUES (?,?,1,0,0)').run(id, username)
      removeRequest.run(id, username)
    } else if (input.action === 'block' && target.source) {
      db.prepare(`INSERT INTO folder_access VALUES (?,?,NULL,NULL,1)
        ON CONFLICT(folder,username) DO UPDATE SET blocked=1`).run(id, username)
    } else if (input.action === 'restore' && target.blocked === id) {
      db.prepare('UPDATE folder_access SET blocked=0 WHERE folder=? AND username=?').run(id, username)
    } else if (input.action === 'invite' && target.source && typeof input.enabled === 'boolean') {
      db.prepare(`INSERT INTO folder_access VALUES (?,?,NULL,?,0)
        ON CONFLICT(folder,username) DO UPDATE SET invite=excluded.invite`).run(id, username, Number(input.enabled))
    } else {reject(400)}
  }

  function open(id, user) {
    const rows = lineage(id)
    if (!resolve(rows, user).source) {reject(403)}
    return {
      members: () => directory(rows, user),
      change: input => change(rows, user, input),
      content() {
        if (roots.has(id)) {return roots.get(id)}
        if (!services.has(id)) {
          services.set(id, createTeam(path + '.' + id, randomBytes(24).toString('base64url'), rows.at(-1).name, id, true))
        }
        return services.get(id)
      },
    }
  }

  return { create, list, open, publish, request, close() {for (const team of services.values()) {team.close()}} }
}
