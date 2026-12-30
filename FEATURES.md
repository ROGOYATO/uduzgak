# Product capabilities

This inventory describes the current implementation and remaining product work.
See [CONTRIBUTING.md](CONTRIBUTING.md) for engineering rules and
[README.md](README.md) for setup.

## Workspace and tasks

| Capability | Implemented behavior |
| --- | --- |
| Hierarchy | Workspace → optional Area → Project → optional List → Task → nested Subtask; checklist items are Task-local |
| Areas, Projects, Lists | Collapsible navigation with list focus across all four views. New tasks inherit the focused list. Create, rename, reorder and delete; project descriptions, focus and completion counts; project archive/restore; safe Task movement; settings and lists open beneath the project heading |
| Task lifecycle | Create, edit, duplicate, archive, restore, delete and move; task actions disclosure; nested Subtask integrity and cascade behavior |
| Task fields | Status, priority, description, start/due dates, project and list |
| Task details | Rename inline in List and Board. Select a task by its title to open one contextual editor with status, priority, dates, title and description, relationships, assignments, fields, subtasks, checklist, time, attachments, recurrence and placement. Navigate between parent and child tasks in the panel. Drafts survive task and view switching. |
| Checklists | Create, edit, reorder, complete, reopen, delete and completion count |
| Tags | Label and filter tasks. Existing local assignment labels are separate from team membership. |
| Custom fields | Text, number, checkbox, select, date and read-only numeric formula; option IDs, type migration, typed filtering and sorting |
| Relationships | Directional blocks, duplicates and references; symmetric related; inverse summaries; dependency-cycle rejection |
| Recurrence | Completion creates a new daily, weekly or monthly occurrence; positive interval and due date required |
| Time | Estimates, manual tracked minutes, start/stop timer and time-entry deletion |
| Attachments | Multiple file selection, local binary storage, task download and unlink. The folder tree supports drop, search, preview of common images, text, audio and video, download and deletion of unlinked files. |
| Activity | Workspace-wide, append-only history of tracked edits. Open Activity to search changes or filter by type in a side panel. Newest first, 100 entries per page, with local dates and times. |

## Views and productivity

The **/** root brings projects, folders, notes, documents, lists and local files together. Use **+** to add an item. Select the logo to see tasks across projects. New item and quick actions open beside their trigger. Manage project opens the full project editor. The desktop logo and collapse control stay in place when the sidebar changes width.

Use **Shift+N** for task entry, **Shift+F** to toggle filters and **?** for shortcuts. In a task description, Ctrl+Enter or Cmd+Enter saves the draft. The toolbar includes saved views and filter sets, and individual active filters can be removed directly.

The four views are **List**, **Board**, **Calendar** and **Timeline**.
List includes editable columns. Timeline includes Gantt scheduling on the same rows. Use **Apply dates** to save a date change in Timeline details. Open **Planning tools** for critical tasks, offsets and working days.
Use **Filter** to sort, filter or save a view. Open a task by title to edit it on the right. The three dots beside
the project name open **Manage project** for lists and project settings.
Choose one of eight project colors there or reset to the stable default.
Use the pencil on a list to rename it. Move offers before and after destinations. In task details, expand Checklist, Subtasks, Relationships, Time tracking, Attachments or Location and recurrence to edit those fields. With more than 100 relationship targets, search by title or page through the results. Your current selection stays available across searches.
Right-click a List row or Board card or use its three-dot button to open
details, rename, duplicate, save as a template, archive or delete. Escape
returns focus to the button. Cards preview two lines of the description.
**Workspace settings** groups Areas, custom fields, people and tags. Switching categories preserves drafts.

| Capability | Implemented behavior |
| --- | --- |
| List | Edit status, priority and both dates directly in each row. Projects with lists show a List column. Manual ordering by drag handle, move menu or arrows within sibling groups. Undo the latest reorder until the next workspace edit. Flat or grouped by status, priority or List. Pages show up to 100 tasks. Search covers all matches and bulk edits apply to the current page. |
| Board | Group by status or a Select custom field. Create workflows and columns from the board. Drag or select a custom stage independently of task status. Pages of up to 100 tasks split into To do, Doing and Done. Search covers all pages and bulk edits apply to visible cards. Use the status selector or drag to a column. Expand the calendar control to edit dates. Supports keyboard moves, filter reset and safe one-step Undo |
| Calendar | Month navigation, Today and All months, schedule undated tasks in place or drag to reschedule due dates, daily counts, scrollable busy days on desktop, a narrow-screen agenda with weekdays, undated Tasks last. Each project remembers its month while switching views. Pages of up to 100 tasks follow month filtering. Daily counts indicate partial days. Bulk actions affect the current page. |
| Timeline | Order by due date, with undated tasks last. Single dates and draggable date ranges share one scale. Assign a due date in place to unscheduled tasks. Pages of 100 tasks share the full filtered project scale, dependencies and schedule analysis. Bulk edits and critical task selection apply to the current page. Fit, week, month and year ranges, external duration labels for narrow bars, date-scaled bars, duration-preserving drag within the visible range, keyboard date editor, milestones, baselines, dependencies and conflicts, critical paths, working-week and holiday calendar, resource contention and derived forecast dates |
| Search and sort | Title/description search and view selection; collapsible status/priority/due-date and custom-field filters; created/title/due-date/priority/manual/custom-field sort |
| Preferences | Per-view filters/sort, shared project focus and List grouping; saved filter sets and saved views |
| Bulk actions | Edit status and priority directly. On narrow screens, More fields reveals dates, tags, people, custom fields and project/list moves. Selection changes cancel pending delete confirmation. Archive, restore and delete apply to the selected visible tasks. |
| Templates | Preview saved lists, tasks, subtasks and checklists before copying. Choose a destination for Task templates. Copies receive fresh IDs. |
| Root folder | Search projects, local files, task lists, documents and notes by name or page text. Create folders up to six levels deep, including empty ones. The row menu creates nested items, renames or moves a whole branch and removes folders while keeping their contents one level up. Deleting a list keeps its tasks in the project. Export text, move pages between projects and edit titles in place. |
| Shared folders | Create a private server folder, add existing accounts through People and manage invitations. Children inherit access. Block a member in a branch or restore access without changing its parent. Local shortcut positions are independent of permissions. |
| Teams | Register with a team key. Accounts keep multiple memberships after sign-out. Sessions last 30 days. Try a keyless local demo shared across tabs until the server restarts. Each team is a folder with Chat, Tasks, Files and People. Search and move its local shortcut under /. The server checks membership before returning the member list or shared content. A team key admits a member to the configured team. Shared subfolders can restrict inherited access. Personal projects remain local. |

List, Board, Calendar, Timeline, activity history and relationship targets share previous, next and direct page controls.

All views use the same filtered and ordered active Tasks. Gantt forecasts are
derived, not saved schedule changes. Undo records a new edit and expires after the next workspace change.
Board and inline status changes support Undo when neither direction triggers
recurrence.

Saved filter sets capture filters only; saved views also capture Project focus,
sort and grouping. Neither changes the active view mode or copies Workspace
data. View-specific filters and sort restore when returning to a layout.

## Persistence and optional sharing

**Data & sync** shows backup and recovery first. Expand **Encrypted sharing** to choose a destination, check your server, or share changes manually. **Prepare changes** stages selected fields on this device. Choose the remote storage before using **Upload changes** or **Preview changes**. Opening a section does not initiate a transfer.

| Capability | Implemented behavior |
| --- | --- |
| Local Workspace | IndexedDB with separate task and activity records, validated documents, invalid-data recovery, save retries and stale-tab protection. Failed asynchronous saves leave edits in the tab for export. |
| Preferences | Separate versioned document, best-effort persistence and stale Project repair |
| Backups | Unencrypted versioned JSON export of workspace and preferences. Review counts and export time before explicit replacement. Cancellation and invalid files leave the workspace unchanged. |
| Local recovery | Saved JSON sizes, opt-in rotation of three unencrypted IndexedDB copies, individual downloads and confirmed deletion |
| Migration | Stepwise versioned migration framework; current format remains version 1 |
| Room staging | Manual selection of Task title/status/priority; locally authenticated encryption; durable outbox |
| Upload | Explicit encrypted upload and queue status, optional durable API or transient relay |
| Remote preview | Explicit download, authenticated register reconstruction and comparison; ciphertext-only cache, fail closed on invalid proof or unavailable remote |
| Optional infrastructure | Room-scoped reader/writer credentials, CouchDB opaque packet storage and memory-only relay with quotas |

See [local-first design](docs/LOCAL_FIRST_P2P.md) and the
[Room cache decision](docs/adr/0001-authenticated-room-cache.md). A Room is
not a Workspace. No automatic Apply, background sync or full Workspace merge
is enabled.

## Accessibility and interaction

Tasks, Teams, the root folder and Data & sync have separate
screens. Local URL fragments support direct links and browser history. Switching
screens preserves in-memory editor drafts. Reloading restores saved data only.

Semantic navigation, skip link, keyboard search, focus indicators, section
disclosures, an Area-grouped project sidebar with a compact narrow-screen
picker, on-demand reorder destinations, and narrow-screen
overflow controls are implemented. These are foundations, not a
completed mobile or accessibility audit.

## Not implemented

- Authenticated application accounts, membership, roles, invitations, comments, mentions and notifications.
- Complete multi-device Workspace synchronization, conflict recovery, realtime collaboration and WebRTC transport.
- Public integration API, OAuth, webhooks and integration framework.
- Secure invitations, individual credential revocation and production deployment protections.
- Final original design system, touch-device verification and accessibility review.
- Formal product-name clearance and public-release license review.
