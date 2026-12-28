# Workspace backup and restore

## Sub-features

- Export a versioned Workspace and preferences backup.
- Import the exported file into a different browser context.

## How to get to it (user POV)

Use `Export backup` in the Workspace data toolbar. Open a fresh browser context and choose `Import backup` with that file.

## Driving it with Playwright

Run `python .cursor/skills/verify-uduzgak/scripts/verify.py --feature backup`.
Create a Project and Task, click Export and capture the actual download. Read its JSON and verify version 1 and the synthetic Task. Open a separate isolated context, confirm the empty Workspace, select the downloaded file in `Import backup`, cancel with Escape, then select the same file and choose `Replace workspace`. Confirm the Task status control is visible. Capture `backup-restored` evidence and retain the original JSON.

Abort a workspace transaction after its write request succeeds. Check the unchanged durable document, retry, download the new recovery copy and verify its contents. Disable automatic copies, confirm deletion and check a stale tab cannot overwrite the successful retry.

Import 257 tasks and verify that Board, Timeline and List each render only 100 task entries. Focus the last row or card, open its menu with Enter and check that Escape restores focus. Switch pages and check the task boundaries. In List, edit a task in the first group and reload. Restore the original single-task export and verify that no extra tasks remain after reload.

## Gotchas

- Import replaces the target Workspace. Use only a disposable context.
- Checking that a download started is not enough: verify file content and restore through the UI.
