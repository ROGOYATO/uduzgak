# uduzgak

Tasks, notes, documents and chats as files in folders you can share. You run it yourself, and everything people keep in it is an ordinary file on your disk.

## Try it

You need Node.js 22.13 or later.

```bash
npm install
npm run dev
```

Open the address it prints and choose a demo user:

| Demo user | What they can do |
| --- | --- |
| `demo-ada` | Owns the folder “Robot project” |
| `demo-bob` | Can edit it |
| `demo-cem` | Can only view it |

The password for all three is `uduzgak-demo`. Open a private window to sign in as a second person and watch changes arrive. Demo users only work on the computer that runs the server.

## One root folder

Everyone has one root folder, `/`. It holds your own files, and the folders others share with you. The extension decides what a file is:

| File | Type | On disk |
| --- | --- | --- |
| `Name.list` | Task list, shown as a list, a board or a calendar | Markdown checklist |
| `Name.chat` | Chat with attachments and calls | Folder with `messages.jsonl` and the attached files |
| `Name.note` | Note | Plain text |
| `Name.md` | Document | Markdown |
| `People.people` | Who can open the folder it is in, and what it shares | JSON |
| anything else | Upload, with a preview for images, sound, video and text | The file itself |

Press “+” on a folder to add something to it. Type a name, or click elsewhere to keep the gray one.

You can change these files with any editor while the server runs.

### Task lists

```markdown
- [ ] Order motors !high @demo-bob due:2027-01-08
    Ask for the 12 V version.
- [/] Test the battery
- [x] Pick a frame
```

`[ ]` is to do, `[/]` is doing and `[x]` is done. `!high` or `!low`, `@username` and `due:` belong at the end of the title, in any order. Indented lines are the note. Typing the same words into “Add a task” works too.

### Sharing

Nobody else can open anything in your root folder until you share a folder in it. Sharing creates its `People.people`:

```json
{
  "people": { "demo-bob": "edit", "demo-cem": "view" },
  "shares": { "*": "edit", "Plan.md": "view", "Budget.note": "none" }
}
```

- `people` says what each person can do: `edit`, `view` or `none`.
- `shares` limits each item for everyone but you. `*` is the default for the rest. Nobody gets more than their own access.
- Folders inside follow the same rules. Give one its own `People.people` to make an exception for someone. `none` keeps a person out of the whole branch.
- Only the owner of the root folder can change these files. Deleting one stops the sharing it describes.
- A file with a mistake in it shares nothing.

## Run it for others

```bash
npm start
```

This builds the app and serves it on `http://localhost:4173`. It only accepts connections from the same computer. To let others in, put a reverse proxy with HTTPS in front of it that passes on the `Host` header and sets `X-Forwarded-For`. Then give people the sign-up key.

[Caddy](https://caddyserver.com) does all of that, certificate included, with this `Caddyfile`:

```
files.example.com {
    reverse_proxy 127.0.0.1:4173
}
```

It needs a computer that stays on and keeps its disk, such as a small Linux server. Hosts that only run functions or static pages, or that empty the disk on every deploy, will not work.

| Variable | Meaning | Default |
| --- | --- | --- |
| `UDUZGAK_DIR` | Where everything is kept | `~/.uduzgak` |
| `UDUZGAK_SIGNUP_KEY` | Key for creating an account from another computer, at least 20 characters | Not possible |
| `UDUZGAK_DEMO` | `0` turns the demo users off | On |
| `UDUZGAK_ICE_SERVERS` | JSON array of STUN and TURN servers for calls outside your network | None |
| `PORT` | Port for `npm start` | `4173` |

To back up, copy the whole directory. `files/<username>/` holds each root folder and `users.sqlite` the accounts. Deleted items move to `files/.trash/` and stay there until you empty it.

## Limits

- Files are not encrypted on disk. Whoever runs the server can read them.
- Changes arrive by asking the server every few seconds. Two people cannot type in one text file at the same time: the second one chooses which version to keep.
- A file can be 20 MB, a root folder 1 GB, and a call six people.
- There is no way to reset a forgotten password.

[CONTRIBUTING.md](CONTRIBUTING.md) explains the code.
