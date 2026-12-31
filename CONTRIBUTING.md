# Contributing

```bash
npm run check
```

This runs the linter, the tests and the build. Then try it in a real browser, which needs Chrome or `CHROME_PATH`:

```bash
npm run journeys
```

## Where things are

| Path | Contents |
| --- | --- |
| `shared/` | File types, IDs and the task list format, used by the servers and the browser |
| `accounts/` | The account service: accounts, sessions, and the directory of servers and folders |
| `accounts/demo/` | What the demo users start with, as real files. Raise `demoVersion` after changing them |
| `website/` | Docker setup of the app and the accounts |
| `file-server/` | Docker setup of the server add-on |
| `server/` | The server people run themselves. It never imports from `accounts/`, and needs no packages |
| `server/host.mjs` | Checks the pass of every request, and connects a new server to its owner |
| `server/passes.mjs` | Signs and reads passes, which tell one server who someone is |
| `server/served.mjs` | Which folders are shared. The only place that reads or writes the `.server` file |
| `server/people.mjs` | Who may do what. The only place that reads or writes `People.people` |
| `server/files.mjs` | Every request about files. Each one goes through `open` or `openPlace` |
| `server/disk.mjs` | The only code that touches the files |
| `src/connections.ts` | Builds the root folder from all servers, and connects, shares and moves folders |
| `src/Desk.tsx` | Loads the tree and shows the view for the open item |
| `src/items.tsx` | Create, rename, move, delete, upload and drag |
| `src/*View.tsx` | One view per file type |
| `test/journeys.mjs` | What people do, in a real browser |

## Rules

- **The files are the data.** Do not add a second place that stores or caches what a file says, beyond what can be rebuilt from it.
- **Access is decided on the server**, in `people.mjs`. The browser hides what you cannot do, but never decides it. A new request needs a test that someone with `view` and someone without access are refused.
- **Check access after reading the request body.** It can change while an upload is on its way.
- **One tree, one set of actions.** Your own folders and shared ones use the same components.
- To add a file type, start with `shared/file-kinds.mjs`. The type checker shows the rest.
- Delete before you add. Comments explain why, never what.

- **The account service never sees files, folder names or folder passwords.** Those go straight between the app and the server.
- A path in the app starts with the ID of a server, and a path on a server with the username of its owner. `src/api.ts` translates.
- Raise `shared/version.mjs` when the app needs something older servers cannot do.

[PLAN.md](PLAN.md) has the decisions behind this, and what is still to come.

For reviews we use [deslop and the code quality review](https://github.com/cursor/plugins), [improve-codebase-architecture](https://github.com/mattpocock/skills), [Impeccable](https://github.com/pbakaus/impeccable) and the interface skills by [Jakub Krehel](https://github.com/jakubkrehel/skills) and [Emil Kowalski](https://github.com/emilkowalski/skills). `.claude/skills/verify` covers checking a change in the running app.
