---
name: verify
description: Drives the real uduzgak app in Chrome to prove a change works for the people using it. Use after changing anything in src/, server/, accounts/ or shared/, and before saying a change is done.
---

# Verify uduzgak

Unit tests cover the servers and the file formats. Only a browser shows whether someone can use the result.

## Run the journeys

```bash
npm run journeys
```

```bash
npm run journeys -- --dev
```

Name some to run only those: `npm run journeys -- share tasks`. They build the app first. Run both: `npm run dev` mounts every component twice, which has broken dialogs that worked in production. Each journey starts its own server on a free data directory, so they run side by side and never touch `~/.uduzgak`. They need Chrome, or a Chromium at `CHROME_PATH`. `SCREENSHOTS=<directory>` keeps a picture of every page at the end.

| Journey | Proves |
| --- | --- |
| `files` | Create, rename, move, drag, delete, undo, find, upload, preview |
| `share` | What the People file allows is what others see, while they watch |
| `tasks` | List, board, calendar and filter, two people at once, and the Markdown they write |
| `text` | Autosave, conflicts, changes made on disk, no HTML from Markdown |
| `chat` | Messages, attachments, view-only access, a video call |
| `connect` | Folder IDs and links, passwords, being removed, `Connected.folders` on a second device |
| `servers` | A server of its own: setup link, moving a folder to it, offline and back, unsaved text |
| `demo` | What each demo user sees at first, a folder password, an exception inside a folder |
| `account` | Sign up, sign in, sign out, 320 pixels wide, keyboard |

## Look at it yourself

Start a separate server, so your own data stays out of it:

```bash
npm run build && UDUZGAK_DIR=$(mktemp -d) PORT=4390 node accounts/run.mjs
```

It is ready when it prints its address. Sign in with the demo buttons, or as `demo-ada`, `demo-bob`, `demo-cem` or `demo-dia` with the password `uduzgak-demo`. Use one browser context per person. Addresses follow the folders: `/#/Robot%20project/Tasks.list` for the owner, `/#/@<server ID>/Robot%20project/Tasks.list` for the others. Demo users are connected already, anyone else opens `/#join=<folder ID>` first. Stop the process you started when you are done.

Find controls by role and name: `Actions for <file>`, `New`, `Access for <user>`, `<file>` for its sharing setting.

## What counts as proof

- Act as a person would, through the page. Then check the page **and** the file in `$UDUZGAK_DIR/servers/<server ID>/files/…`.
- For anything about access, look as the owner, as someone who can edit, as someone who can view and as someone without access.
- For anything visual, look at 1200 and 320 pixels, light and dark, with a long name and with nothing to show.
- When a behavior is new, add it to a journey in `test/journeys.mjs` and to the table above.
