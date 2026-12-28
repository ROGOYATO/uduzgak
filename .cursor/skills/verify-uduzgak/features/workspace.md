# Workspace persistence

## Sub-features

- Tab first to the skip link. Enter moves focus to Tasks. Each screen exposes one visible main landmark and a skip link targeting the current screen.

- Reach task work immediately on desktop and mobile, navigate to Data & sync and back. Project management follows task work and has a direct link in the project header.
- Display a long unbroken project name on Dashboard without horizontal page scrolling at 390 and 320 px.
- Check that only the selected screen is visible, its navigation link is current and keyboard focus follows the target. Exercise Back and Forward and return to unsaved checklist and tracked-time drafts.
- Check that one sidebar borders the workspace at every width. Collapse and expand it. Open Goals from Dashboard, return to Dashboard, open settings and select a project from the same sidebar. Reject duplicate React keys during the browser journeys.
- Create a Project and Task through the normal forms.
- Open the task Actions disclosure and press Escape to close it; low-frequency actions are not displayed by default.
- At 320 px in both themes, a delayed scroll notification leaves the menu visible. Moving the trigger by scrolling closes the menu.
- Open one Task details panel from its title, and close it to return to the working view.
- Check that desktop and mobile both expose just List, Board, Calendar and Timeline. Verify a rule draft survives switching categories in Workspace settings → Automations.
- Confirm the empty Checklist and Subtasks editors start closed. Open Checklist. Keep checklist and tracked-time drafts when switching views; save both through the ordinary UI. Verify one entry per task in List and Timeline, editing in the details panel, and no page-wide horizontal overflow at 390 px.
- Create a text custom field, save its value on blur and reload.
- Change Task status and restore from local storage after reload.
- Reject a synthetic storage write, retain the edited title and project description, retry explicitly and verify after reload.
- Create and select a list, delete it before submitting a task draft, and verify no stale list ID is persisted.
- Rename a list through its pencil control and verify focus returns after saving. Open Time tracking, Relationships, Attachments and Location and recurrence before editing their fields.
- Create a task relationship and attach a file; reload to verify the relationship and metadata only, then delete the attachment.
- Apply a bulk status change only to the visible selection, leaving hidden Tasks unchanged. Bulk controls appear after selection and remain available with filters collapsed.

## How to get to it (user POV)

Open uduzgak; use `Project name`, `Add project`, then `Task title for Verification project` and `Add task`.

## Driving it with Playwright

Run `python .cursor/skills/verify-uduzgak/scripts/verify.py --feature workspace`.
Check that the wide view buttons and the narrow Task view picker agree after resizing. Open Manage project, Workspace settings and Filter before editing their respective controls. The fresh context starts with `Create your first project`. Confirm focus moves to the task name on creation and selection controls stay hidden until the first task exists. Create `Verification project` and `Verification task`, select `doing` from `Status for Verification task`, reload, and confirm the Project heading and selected status. Read the persisted workspace document without mutating it and confirm the Task has `doing` status. Then simulate a write failure only for the Workspace storage key in the disposable context. Attempt a title edit, confirm the alert, retained draft and unchanged stored Workspace, restore normal writes, and retry. Verify the new title after reload. Create a second Task, select all, filter to To do, and apply Done. Clear filters and verify only the visible Task changed and selection cleared. Open a Task by its title (accessible name `Open details for …`) before editing details, including after reload. Capture before, details, rejected, bulk and after evidence. The same journey verifies 1440, 390 and 320 px entry navigation and draft persistence for checklist/time editors.

## Gotchas

- A successful render before reload alone does not prove persistence.
- The task status is a select value (`doing`), not the display spelling (`Doing`).
