# uduzgak

Local-first project and task management, built with React, TypeScript and Vite.
No account or server is required. Personal tasks, documents and files stay on this device. Team tasks, messages and shared files go to the team server. Encrypted task exchange is a separate optional service.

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
- Use List, Board, Calendar and Timeline. List combines editable columns and grouping. Timeline includes Gantt scheduling.
- Save filters/views, perform bulk actions, reuse templates and organize notes, documents and task lists in folders.
- Recover, export or import a validated Workspace backup.
- Optionally stage encrypted Task fields and manually upload or preview Room changes.

See [FEATURES.md](FEATURES.md) for the current feature inventory and limitations,
and [PRODUCT.md](PRODUCT.md) for the confirmed product direction.

## Team and files

Select **Personal** to search projects, lists, notes and documents together. Use **+** beside Personal or a project to create a folder or item. Choose **… → New item here** inside a folder to nest another folder, list, note or document. Use **…** to rename or move items. **Remove folder** moves its contents up one level. **Delete list** asks for confirmation and leaves all tasks in their project. Lists belong to projects. Notes and documents can also sit at the top level. **All tasks** and **Files** under Personal only show local data.

For a quick local trial, start `npm run dev` with Node 24 and open **Join team → Try demo team**. The display name is optional. Open the same local URL in another tab and join again to try chat, shared tasks, files and Meet. The demo is only available on loopback. It uses a separate in-memory database shared between local sessions and clears when the server restarts. Use test data only.

To join a configured team, open **Join team** on the same origin as the host. Use a display name and the temporary team key shown in the server terminal. The dev server includes the Team API. For a local built copy use `npm run team` on Node 24. It serves the app and API at `http://127.0.0.1:4173`. A static build alone has no Team API.

- Join again with a different key to add another team in the same sidebar. Each team opens directly to Chat. The Tasks tab is a shared checklist. Files collects uploads from every channel in that team. Uploading here posts a copy to #general. Reloading the tab disconnects every team. Leaving one team keeps other connections open.
- **New channel** creates a channel shared by everyone with the team key. Enter sends a message. Shift+Enter adds a line. The paperclip shares a file from the device or the local Files collection.
- **Meet** opens a live audio and video meeting inside the current channel. Select it to start or join. The badge shows the number of participants. Microphone and camera start off. Leave or press Escape to disconnect. Everyone with the team key can join. No invitation post or external meeting account is required.
- The key changes at restart unless the host explicitly sets `TEAM_KEY` to a long random secret (20–128 printable non-space ASCII characters). The browser keeps it in memory for the session. Display names are unverified. Anyone with the key can read every channel, download shared files and edit or delete team tasks.
- The server stores shared tasks, conversations and shared copies in plain SQLite at `~/.uduzgak/team.sqlite`. Set `TEAM_DIR` outside the served directory to isolate a team. Shared files are limited to 20 MiB each and 512 MiB total. The service has no per-member permissions or message retention controls. Use test data on a trusted host. For other devices use a trusted HTTPS reverse proxy to the built service. Keep the Vite dev server private.
- **Files** keeps local originals in a separate IndexedDB database. Removing a task attachment leaves the file in Files. Download important files separately before changing origins or clearing browser data. Workspace JSON and recovery copies include page text and attachment references. They exclude file bytes and team history.

### Hosting Meet

Use localhost for development and HTTPS for other devices. The team server exchanges WebRTC connection information in memory. It does not record calls. A disconnected participant expires after about 30 seconds. Each channel supports up to six people. Each browser connects to each other participant, so bandwidth use increases with group size.

By default Meet tries direct connections only. For networks that cannot connect directly, set `MEET_ICE_SERVERS` on the team server to a JSON array such as `[{"urls":"turns:relay.example.org:5349","username":"<user>","credential":"<password>"}]` and replace the example values. Supply one URL per entry. A STUN server alone cannot relay media. Joined clients receive these credentials, so use scoped relay credentials and limit usage on the relay. Do not use relay administrator credentials.

### Hosting several teams

Set the server environment variable `TEAM_KEYS` to a JSON object mapping team names to distinct random secrets. For example, the shape is `{"Design":"<first secret>","Robotics":"<second secret>"}`. Replace both placeholders with independent 20–128 character secrets before starting the server. Keep this value out of client code and version control. Team names can contain up to 80 UTF-8 bytes.

This mode takes precedence over `TEAM_KEY`. Each team name selects a separate SQLite file in `TEAM_DIR`. Keep the same name to rotate its key. Changing the name starts a separate database. Unset `TEAM_KEYS` to serve the single-team database again. Personal projects and local backups never merge with the shared checklist.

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
| `src/application/` | Store, commands, activity and page editing |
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
