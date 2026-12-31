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
| `shared/` | File types and the task list format, used by the server and the browser |
| `server/people.mjs` | Who may do what. The only place that reads or writes `People.people` |
| `server/files.mjs` | Every request about files. Each one goes through `open` or `openPlace` |
| `server/disk.mjs` | The only code that touches the files |
| `server/accounts.mjs` | Accounts, passwords and sessions |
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

[PLAN.md](PLAN.md) describes where this is going: folders on servers that anyone can run.

For reviews we use [deslop and the code quality review](https://github.com/cursor/plugins), [improve-codebase-architecture](https://github.com/mattpocock/skills), [Impeccable](https://github.com/pbakaus/impeccable) and the interface skills by [Jakub Krehel](https://github.com/jakubkrehel/skills) and [Emil Kowalski](https://github.com/emilkowalski/skills). `.claude/skills/verify` covers checking a change in the running app.
