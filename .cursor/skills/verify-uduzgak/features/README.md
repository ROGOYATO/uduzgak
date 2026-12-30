# uduzgak verification feature map

Run the corresponding `--feature` value from the repository root, using `scripts/verify.py` from this skill. Each journey builds its fixture through the UI in a fresh context, and the harness retains evidence in the printed directory.

| Feature | Journey | Observable proof |
| --- | --- | --- |
| Accounts | Register, join two teams, inspect People, move and search a team folder, reload, sign out across tabs, sign in by ID from Add People, preview and publish a local folder | Both memberships survive sign-in. A member added by ID can open a note and see an upload, without the local team shortcut. A second account inherits shared folder access and loses only the blocked branch. |
| [Workspace](workspace.md) | `workspace` | Project and Task persist; failed edit retains draft and retry succeeds |
| [Board](board.md) | `board` | Status selector, pointer drag, safe Undo, recurrence and reload |
| [Gantt](gantt.md) | `gantt` | Schedule, workweek, excluded dates, view switching and persistence |
| [Search](search.md) | `search` | Filtered visibility, reset, unchanged Workspace |
| [Backup](backup.md) | `backup` | Exported file restores in a separate context |
| [Local encrypted staging](staging.md) | `staging` | Staged encrypted changes, queue count, no upload |
| [Remote preview](remote-preview.md) | `remote-preview` | Ciphertext-only cache, reload, wrong key and offline rejection |

Run `--feature all` to execute the mapped journeys. This is intentional verification, not a new mandatory CI workflow. Maintain the map as user-facing behavior changes.
