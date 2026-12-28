# uduzgak

Local-first project and task management, built with React, TypeScript and Vite.
No account or server is required. Workspaces stay on the device unless the user
explicitly exports data or stages and uploads selected encrypted Task fields.

This is a ROGOYATO project. Development changes target the
[ysoktar/uduzgak](https://github.com/ysoktar/uduzgak) fork, not the
[original repository](https://github.com/ROGOYATO/uduzgak).

## Run locally

Requires Node 24 and npm.

```sh
npm ci
npm run dev
```

For a production build, run `npm run build` and serve `dist/` from a static
HTTPS host. Data is origin-specific: changing the host or port does not migrate
the old browser storage. Export a backup before moving to another origin.

## What it does

- Organize Projects in optional Areas, Tasks in optional Lists, and nested Subtasks.
- Manage checklists, relationships, tags, local assignees, fields, recurrence and time tracking.
- Use List, Board, Calendar and Timeline. List combines editable columns and grouping. Timeline includes Gantt scheduling. Manage Automations in Workspace settings.
- Save filters/views, perform bulk actions, reuse templates and track Goals.
- Recover, export or import a validated Workspace backup.
- Optionally stage encrypted Task fields and manually upload or preview Room changes.

See [FEATURES.md](FEATURES.md) for the current feature inventory and limitations,
and [PRODUCT.md](PRODUCT.md) for the confirmed product direction.

## Storage and sharing

Each browser origin starts with a fresh IndexedDB database (`uduzgak-records`).
There is no automatic import from the earlier single-document database or
localStorage. To transfer data, export JSON from the previous build first.
Task and activity rows use array positions to preserve order. IndexedDB stores
full groups of 128 together and applies individual edits when loading them.
Bulk changes can rebuild a group. A title edit
writes the affected task, new activity and workspace metadata atomically.
Moving or deleting tasks can rewrite the shifted range. The app loads
the workspace and preferences together, then commits edits asynchronously.
If a save fails, retry or export from the open tab. A stale tab cannot overwrite
another tab's changes. Export any edits before reloading that tab.

In **Data & sync**, **Automatic backups** is off by default. Enabling it makes
one copy immediately. Further saved workspace edits create a copy after a
short idle period. The latest three unencrypted copies stay in this browser
until rotated, explicitly deleted or removed with site data. Turning backups
off keeps existing copies. Download a copy and select **Import backup** to
restore it. Keep a separate export outside the browser for device loss.
Sizes measure UTF-8 JSON payloads and exclude browser storage overhead.

Room packets, clocks and queued encrypted changes use separate local IndexedDB
storage. Backups cover the Workspace and view preferences, not Room credentials,
encrypted queues or remote caches. Local People are assignment labels, not
authenticated accounts. Remote preview does not apply changes or automatically
synchronize the Workspace.

- [Local-first design and remaining synchronization work](docs/LOCAL_FIRST_P2P.md)
- [Self-hosted CouchDB API](docs/SELF_HOSTED_NOSQL.md)
- [Optional ephemeral relay](docs/EPHEMERAL_RELAY.md)
- [Authenticated Room cache decision](docs/adr/0001-authenticated-room-cache.md)

## Development

| Path | Responsibility |
| --- | --- |
| `src/domain/` | Entities, invariants, reducers and pure projections |
| `src/application/` | Store, commands, activity and automation transactions |
| `src/persistence/` | Versioned storage, backups and encrypted packet transport |
| `src/sync/`, `src/p2p/` | Room envelopes, register changes, outbox and preview |
| `src/BrowserApp.tsx` | Browser storage and application composition |
| `src/WorkspaceRoot.tsx` | Store subscription and command/UI wiring |
| `src/App.tsx` and feature components | Workspace interactions |
| `server/` | Optional encrypted relay and durable API |

```sh
npm run lint
npm run build
npm exec -- vitest run --maxWorkers=2 --testTimeout=30000
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for engineering boundaries and
[verification policy](docs/LOCAL_VERIFICATION.md) for local checks and CI.
The [browser verification guide](.cursor/skills/verify-uduzgak/SKILL.md)
contains executable runtime journeys.

## Identity and licensing

The source and UI are independently developed. No proprietary competitor assets
or source code are included. The working name is uduzgak; formal name/trademark
clearance remains open. No license for the project's own code has yet been
published. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for dependency
licensing and release obligations.
