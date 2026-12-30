# uduzgak

Local-first folders, lists and tasks, built with React, TypeScript and Vite.
Local work needs no account. Tasks, documents and files stay on this device until you choose to share them. Team tasks, messages and shared files go to the team server. Encrypted task exchange is a separate optional service.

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

- Create lists directly in folders. Group tasks into sections or divide them into nested subtasks.
- Manage checklists, relationships, tags, local assignees, fields, recurrence and time tracking.
- Use List, Board, Calendar and Timeline. List combines editable columns and grouping. Timeline includes Gantt scheduling.
- Save filters/views, perform bulk actions, reuse templates and organize notes, documents and task lists in folders.
- Recover, export or import a validated Workspace backup.
- Optionally stage encrypted Task fields and manually upload or preview Room changes.

See [FEATURES.md](FEATURES.md) for the current feature inventory and limitations,
and [PRODUCT.md](PRODUCT.md) for the confirmed product direction.

## Team and files

Select **/** to browse and search the tree. Use **+** to create a folder, list, note or document or upload a file. Use **… → New item here** on a folder to add an item there. The list menu opens next to its button. **Manage list** opens the full editor. Click the logo to return to local tasks.

**Remove folder** moves its contents up one level. **Delete list** removes the list and its tasks. Deleting a section keeps its tasks in the list. Drop files at the root or choose **File** in the picker. Select a file to preview, move, download or delete it. Remove task attachment links before deleting a file.

For a quick local trial, start `npm run dev` with Node 24 and open **Teams → Try demo team**. The display name is optional. Open the same local URL in another tab and join again to try chat, shared tasks, files and Meet. The demo is only available on loopback. It uses a separate in-memory database shared between local sessions and clears when the server restarts. Use test data only.

### Shared folders

Create a team under **Teams** or use **+ → Shared folder**. Each opens as a folder with a **People** file. Add an account by username or user ID. Alternatively, share the team ID from **People**. A signed-in user can enter that ID in **Teams → Request to join**. The owner or someone allowed to add people can approve or reject requests in **People**. Requests grant no access until approved. Members can move a shortcut with **… → Move to…** without changing permissions.

To share an existing local folder, use **… → Add People** or **New item → People**. Sign in or create your account in the menu. Review the folders, notes, documents, lists and files, then confirm **Add People**. Only the owner has access at first. The root itself cannot be shared.

- The upload includes active task titles and completion states. Archived items, other task details, task attachments and shortcuts to other teams stay local. A populated folder keeps an independent **(local)** copy. Later edits to that copy do not sync. Use the shared folder for collaboration.
- Each transfer supports 64 MiB total, including up to 4 MiB of text and metadata. Individual files can be up to 20 MiB. Retry in the same preview if the connection breaks. If you have already closed the preview, check **Teams** first.
- Select **New folder** inside a shared folder to create a child. Members inherit access to its Chat, Meet, Tasks and Files. A new top-level shared folder starts with just its owner.
- Only the owner can change **Can add people**, **Block** and **Unblock**. An invitation permission passes down to children unless the owner overrides it there. A block denies the entire branch, including direct grants further down. Unblocking restores the prior rules.
- **New shared folder** creates an empty folder. Its local parent and siblings remain private.
- The server stores folder permissions in `accounts.sqlite` and shared content in separate `accounts.sqlite.<folder-id>` files under `TEAM_DIR`. Keep these files together. Each account can own up to 100 folders with up to six levels of nesting.

### Accounts and team membership

Use **Teams → Create account** with a username and a password of 12–256 characters. On localhost the team key is optional. On a remote host, registration requires a configured invitation by default. Set `TEAM_OPEN_REGISTRATION=1` only if you intend to let anyone who can reach the host register and use server storage. Each account has a stable user ID in **Teams**. Each user-created team has a stable team ID in **People**. A server-configured team accepts its invitation key for direct entry. The local host prints a key unless configured below. On another browser, use the same host and sign in with your username or user ID and password. To try two accounts at the same time, use separate browser profiles. Tabs in one profile share a session and local data. Signing out does not clear local data.

- Each team appears in **/** as a shared folder. Expand it for **People** and the individual lists, chats, pages and uploads in that folder. The member list is available to signed-in members. The temporary demo has no permanent members.
- Use **… → Move to…** to place a team in a local folder. This only changes its shortcut on this device. It does not grant access to the parent folder or share local files.
- A browser session lasts 30 days. **Sign out** ends that browser session and retains membership. **Leave team** removes membership and requires a key to rejoin. There is no password recovery yet.
- The server stores salted scrypt password hashes, memberships and hashed session identifiers in `accounts.sqlite` under `TEAM_DIR` (default `~/.uduzgak`). It sends the session in an HttpOnly cookie. Signing out leaves local tasks, documents and files in that browser profile. Use separate browser profiles on shared devices.
- Open a shared folder and use **New item** to create a list, chat, note or document. Use the pencil beside a file to rename it. People, lists and chats keep their icons and identity even if their names match. Save shared text explicitly. Concurrent writes to an older revision are rejected. **Upload** adds ordinary files to the current folder. Chat attachments appear under their channel. Enter sends a message and Shift+Enter adds a line. Configured teams and the demo start with Tasks and Chat. Rotating a configured team key changes future admission and retains memberships.
- The key changes at restart unless the host sets `TEAM_KEY` to a random secret of 20–128 printable non-space ASCII characters. The account API replaces direct key access to configured teams. Demo access remains temporary.
- The dev server includes the team API. For a local built copy run `npm run team` on Node 24 and open `http://127.0.0.1:4173`. A static build alone has no team API. Use HTTPS for other devices with a trusted reverse proxy preserving the original Host header. Keep Vite private.
- Keep `TEAM_DIR` outside the served directory. The single team uses `team.sqlite`. Conversations, tasks and files are stored in plain SQLite. Shared files are limited to 20 MiB each and 512 MiB total. Local JSON backups exclude account data, team history and file bytes.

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
encrypted queues or remote caches. Existing local assignment labels remain separate from team accounts.
Remote preview does not apply changes or automatically synchronize local data.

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
