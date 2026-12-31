# uduzgak

Tasks, notes, documents and chats as files in folders you can share. The files stay on servers that you and the people you work with run, as ordinary files on a disk.

## Try it

You need Node.js 22.13 or later.

```bash
npm install
npm run dev
```

Open the address it prints and choose a demo user:

| Demo user | What they show |
| --- | --- |
| `demo-ada` | Has two servers. Shares “Robot project” from one and “Competition” from the other |
| `demo-bob` | Edits both, and shares “Band” |
| `demo-cem` | Has no server. Views the robot project but edits “Hardware” in it, and edits “Band” |
| `demo-dia` | Is on no list. Gets into “Competition” with its password, `robots-2027` |

The password for all four is `uduzgak-demo`. Open a second one in a private window and watch changes arrive on both sides. Demo users only work on the computer that runs the app. Their files come from [accounts/demo](accounts/demo).

A new account starts without a place for files. On your own computer, “Keep files here” makes one.

## How it fits together

| Part | Who runs it | What it does |
| --- | --- | --- |
| App and account service | One for everyone | The pages, the accounts, and which server has which folder |
| Server | Anyone who wants to keep files | Stores the files and decides who can open them |

You only deal with folders. Each shared folder has an ID like `R4T8-K2M9`. Someone chooses “+” → “Connect to a folder” and enters it, or opens the link. The app finds the server by itself.

## One root folder

Everyone has one root folder, `/`. It holds what is on your servers, and the folders of others that you connected to. The extension decides what a file is:

| File | Type | On disk |
| --- | --- | --- |
| `Name.list` | Task list, shown as a list, a board or a calendar | Markdown checklist |
| `Name.chat` | Chat with attachments and calls | Folder with `messages.jsonl` and the attached files |
| `Name.note` | Note | Plain text |
| `Name.md` | Document | Markdown |
| `People.people` | Who can open the folder it is in, and what it shares | JSON |
| `Name.server` | One of your servers, and the folders it shares. Only in your root folder | JSON |
| `Connected.folders` | The folders of others in your root folder | Kept by your browser, JSON when you download it |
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

`[ ]` is to do, `[/]` is doing and `[x]` is done. `!high` or `!low`, `@username` and `due:` belong at the end of the title, in any order. Indented lines are the note. Typing the same words into “Add task” works too.

### Sharing

Nobody else can open anything in your root folder until you share a folder in it. Sharing gives it an ID and creates its `People.people`:

```json
{
  "people": { "demo-bob": "edit", "demo-cem": "view" },
  "shares": { "*": "edit", "Plan.md": "view", "Budget.note": "none" }
}
```

- `people` says what each person can do: `edit`, `view` or `none`.
- `shares` limits each item for everyone but you. `*` is the default for the rest. Nobody gets more than their own access.
- Folders inside follow the same rules. Give one its own `People.people` to make an exception for someone who can open the shared folder. `none` keeps a person out of the whole branch.
- Only the owner can change these files. Deleting one stops the sharing it describes.
- A file with a mistake in it shares nothing.

What happens when someone connects depends on the folder:

| They are | Result |
| --- | --- |
| On the list with `edit` or `view` | It opens |
| Not on the list, and the folder has a password | They enter it once, and are added with the access you chose for it |
| Not on the list, and there is no password | They cannot open it until you add them |
| Set to `none` | They cannot open it, even with the password |

Someone you remove from a folder with a password is set to `none`, so they cannot come straight back. Removing them again forgets them.

### Several servers

With more than one server, “People” in a folder has “Shared through”, which moves the folder to the server you choose. It keeps its ID, people and password, and nobody has to connect again. “Move…” does the same for other items in the root folder.

### Another device

Your own files are there as soon as you sign in. The list of folders you connected to is in your browser: download `Connected.folders`, then load it on the other device.

## Run a file server

Anyone can run one, on a rented server, a Raspberry Pi or a computer at home. It has to stay on, and it needs a domain. It only needs this repository and [Docker](https://docs.docker.com/get-docker/). Everything is in [file-server](file-server), so go there first:

```bash
cd file-server
```

Copy `example.env` to a file named `.env`, and fill in the copy. It explains each line. There are two ways to reach a server:

- **A tunnel**, for a computer at home. The router needs no changes, and your home address stays private. At Cloudflare, create a tunnel, copy its token to `.env`, and add a published application with your domain and the service `http://files:4180`. Cloudflare can read what passes through it, and its free plan refuses uploads above 100 MB.
- **Direct**, for a computer with its own public address. Point the domain at it, and open ports 80 and 443. [Caddy](https://caddyserver.com) gets the HTTPS certificate.

Start it, and look at what it prints:

```bash
docker compose up -d --build
```

```bash
docker compose logs files
```

The last command shows a link. Open it, sign in and give the server a name. `Name.server` in your root folder has its settings, and can check whether others can reach it.

Without Docker, `npm run server` does the same with Node.js alone. It takes these variables, and needs an HTTPS proxy in front to let others in:

| Variable | Meaning | Default |
| --- | --- | --- |
| `UDUZGAK_APP` | Address of the app. Only its pages may use the server | Required |
| `UDUZGAK_ADDRESS` | Address of this server | `http://localhost:<PORT>` |
| `UDUZGAK_FILES` | Where the files are | `~/uduzgak-server/files` |
| `UDUZGAK_SETTINGS` | Where its settings are | `~/uduzgak-server/settings` |
| `UDUZGAK_ICE_SERVERS` | JSON array of STUN and TURN servers for calls outside your network | None |
| `PORT` | Port to listen on | `4180` |

To update, get the newest version of the repository and run `docker compose up -d --build` again. The app says when a server is too old.

**Back it up yourself.** Nobody else has a copy. These stop the server, write `backup/file-server.tgz` and start it again:

```bash
docker compose stop
```

```bash
docker compose run --rm backup
```

```bash
docker compose up -d
```

To move to another computer, stop the old one for good. Copy `.env` and the folder `backup` into `file-server` on the new one, and run these there. The domain and everyone's folders stay the same.

```bash
docker compose build files
```

```bash
docker compose run --rm restore
```

```bash
docker compose up -d
```

Deleted items move to `.trash` among the files, and stay there until you empty it.

## Run the website

The website is the app and the accounts. There is one for everyone, and it holds no files. [website](website) has the Docker setup, which works like the one of the file server: go there, copy `example.env` to `.env`, and create a tunnel of its own, with the service `http://website:4173`.

```bash
cd website
```

```bash
docker compose up -d --build
```

Backing up and moving work the same way too, with `docker compose build website` on the new computer. The backup has everyone's password hashes and the key that signs people in to servers, so keep it private.

Both can run on one computer. They still only meet over the internet, so either can move away later.

### Without Docker

```bash
npm start
```

This builds the app and serves it with the account service on `http://localhost:4173`. It only accepts connections from the same computer. To let others in, put an HTTPS proxy in front that passes on the `Host` header and sets `X-Forwarded-For`, and set `UDUZGAK_DEMO=0`. With Caddy:

```
uduzgak.example.com {
    reverse_proxy 127.0.0.1:4173
}
```

| Variable | Meaning | Default |
| --- | --- | --- |
| `UDUZGAK_DIR` | Where everything is kept | `~/.uduzgak` |
| `HOST` | Address to listen on. Only change it when nothing but your proxy can reach the port | `127.0.0.1` |
| `UDUZGAK_PROXY` | `1` when your proxy runs on another computer or in another container | Off |
| `UDUZGAK_DEMO` | `0` turns off the demo users and “Keep files here” | On |
| `PORT` | Port for `npm start` | `4173` |

Back up `accounts.sqlite` and `pass-key.pem`. Servers recognize people by that key, so they refuse everyone if it is lost.

## Limits

- Files are not encrypted on disk. Whoever runs a server can read what is on it.
- Whoever runs the account service could sign in to servers as anyone, so people have to trust it.
- While the account service is down, nobody can sign in. Pages that are open keep working for a few minutes.
- A folder is only there while its server is on.
- Changes arrive by asking the server every few seconds. Two people cannot type in one text file at the same time: the second one chooses which version to keep.
- A file can be 20 MB, and a call six people.
- There is no way to reset a forgotten password.

[CONTRIBUTING.md](CONTRIBUTING.md) explains the code.
