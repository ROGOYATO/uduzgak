# Plan: folders on anyone's server

This is a plan. None of it is built yet. The [README](README.md) describes what works today.

## The idea

People only deal with folders. Each shared folder has an ID. You enter the ID, and the folder appears in your root folder `/` like any other. The app finds out by itself which server has it.

The files live on servers that users run themselves. We run only the accounts, and a directory that says where each folder is.

## The three parts

| Part | Who runs it | What it does |
| --- | --- | --- |
| **App** | We serve it, everyone uses it in a browser | Shows your root folder, lists, chats, notes and documents |
| **Account service** | We | Accounts, and which server has which folder |
| **Server** | Anyone who wants to host files, as a separate add-on | Stores the files and decides who can open them |

## Who stores what

### Our database

| Table | Contents |
| --- | --- |
| Users | ID, username, hashed password, optional email |
| Servers | ID, address, owner |
| Folders | ID, and which server has it |

We do not store files, folder names, folder passwords, or who has connected to what.

### A server

- The files, as ordinary folders and files
- The `.server` file of its owner
- A `People.people` file in each shared folder

### The app, for each person

- The IDs of the folders they connected to, and the last known name of each, to show when a server is offline

## What people see

Ada hosts a server. Bob does not.

```
Ada's root                     Bob's root
/                              /
  Robotics.server                Robot project/     from Ada
  Robot project/
  Competition/
  Diary.note
```

Bob sees “Robot project” because its People file lets him in. He is not told about “Competition”. “Diary.note” is not in a served folder, so only Ada can open it.

## The special files

### `.server`

It exists only in the root folder of someone who hosts, and only they can see it. It lists the folders the server serves:

```json
{
  "id": "K7F2-M9QX",
  "address": "https://files.example.com",
  "folders": [
    { "id": "R4T8-K2M9", "name": "Robot project", "password": "<hash>", "gives": "view" },
    { "id": "M2C6-X8PW", "name": "Competition" }
  ]
}
```

- Opening it shows the settings: which folders to serve, their IDs and passwords, and whether the server can be reached.
- One server can serve many folders. Someone with several servers has several of these files.
- It cannot be created in, moved to or uploaded to any other folder.
- Only folders directly in the root can be served.
- Renaming a folder in the app updates the list. If a folder is renamed on the disk, the settings show it as missing and ask which folder it is now.
- Serving a folder gives it an ID and tells our directory. Nobody does that by hand.

### `People.people`

It works as it does today, inside a folder:

```json
{
  "people": { "bob": "edit", "cem": "none" },
  "shares": { "Budget.note": "none" }
}
```

A folder without this file is shared with nobody, even when it is served. Members can see the file, so it never contains a password.

## Connecting to a folder

1. Ada sends Bob the ID, or a link that contains it.
2. Bob chooses **+ → Connect to a folder** and enters it.
3. Our directory says which server has the folder.
4. The app asks that server. The answer depends on the People file:

| Bob is | Result |
| --- | --- |
| Listed with `edit` or `view` | The folder opens. No password is needed. |
| Not listed, and the folder has a password | He enters it once. The server adds him to the People file with the access the owner chose. |
| Not listed, and there is no password | He cannot open it. |
| Set to `none` | He cannot open it, even with the password. |

5. The folder appears in his root, and his app remembers the ID.

Afterwards:

- Changes to the People file apply within seconds.
- Removing someone from a folder that has a password sets them to `none`. Otherwise they could come straight back.
- Changing a folder's password does not affect people who are already in.
- Taking a folder out of your root deletes nothing. You can connect again.
- The owner's name next to a folder tells two with the same name apart.

## Access

Every request passes these steps, on the server:

1. **Who are you?** The app gets a short-lived, signed pass from the account service. It names one user and one server. The server checks the signature, and never sees the account password. A dishonest server cannot use the pass anywhere else.
2. **Is the folder served?** It must be in a `.server` file.
3. **What may you do?** `People.people` decides, as today. The app hides what you cannot do, but never decides it.

Also:

- A folder ID is not a secret. It opens nothing by itself.
- Folder passwords go straight from the app to the server, which keeps only a hash. Wrong guesses are slowed down.
- Usernames cannot change, because People files contain them.
- A server accepts browser requests only from the app's own address.

What this does not protect against:

- Whoever runs a server can read the files on it.
- We could misuse the account service to act as someone, so people have to trust us with accounts.
- If the account service is down, nobody can sign in or connect. Open sessions work until their pass runs out.
- Only the person who runs a server can back it up. The setup has to say so.

## Setting up a server

| Way | For |
| --- | --- |
| Docker Compose, the main way | Rented servers, network storage, anyone who knows Docker |
| One command with Node.js | Trying it, or no Docker |
| Installer for Windows and Mac, later | People who do not use a terminal |

```yaml
services:
  uduzgak:
    image: uduzgak/server
    volumes:
      - ./files:/files
      - ./settings:/settings
    environment:
      ADDRESS: files.example.com
```

1. Start it. It prints a link.
2. Open the link and sign in. That connects the server to your account.
3. Name it. The `.server` file appears in your root.
4. Tick the folders to serve, and choose who can open each one.

The owner provides the address. The setup supports a domain with an automatic certificate, an existing web server in front, or a tunnel service for a home connection. It then checks that the server can be reached from outside, and says what to fix if not.

To back up, copy `files` and `settings`.

## Accounts

- One account works for every server.
- An email is optional and only used to reset the password. The sign-up says that without one, a forgotten password cannot be recovered.
- Someone without a server can open folders of others, but has no place for files of their own. The app says so and offers the server add-on.

## What changes in the code

| Today | Becomes |
| --- | --- |
| `server/accounts.mjs` | The account service, with the directory of servers and folders |
| `server/files.mjs`, `people.mjs`, `disk.mjs`, `chats.mjs`, `meet.mjs` | The server add-on |
| `src/` | The app, which talks to several servers instead of one |
| One home per user in `files/<username>/` | One owner per server, with their root in `files/` |
| `UDUZGAK_SIGNUP_KEY` | Not needed. Anyone can create an account, and folders decide who gets in. |

The file types, the task format, the access rules and the views stay as they are.

## Order of work

Each step works by itself and is checked in a real browser before the next one.

1. **Split.** Separate the account service from the server, with signed passes between them. Nothing changes for people yet.
2. **`.server` and folder IDs.** The settings page, the directory, and connecting to a folder by ID.
3. **Folder passwords.** Joining with one, blocking and changing it.
4. **Several servers.** Folders from different servers in one root, and what to show when one is offline.
5. **Easy setup.** Docker image, setup link, address check, update notice.
6. **Going live.** Our account service on a real server, with password reset by email.
7. **Later.** Local copies, an installer, and servers that work without our account service.

## Still to decide

None of these blocks the first step.

- Where a new item goes when someone hosts several servers. Suggested: the server used last, with a choice in the “+” menu.
- Whether to back up the list of connected folders. It lives in the app, so a new device starts without it. Suggested: export and import it as a file.
- Local copies: whether they only download, or also send changes back.
