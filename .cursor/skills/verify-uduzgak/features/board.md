# Board status and Undo

## Sub-features

- Switch from List to Board, move using the status selector and reverse the last move.
- Drag a Task into another status column; verify it belongs to the destination task list.
- Invalidate Undo after a subsequent Workspace edit.
- Complete a recurring Task without offering a partial reversal; persist both occurrences.

## Driving it with Playwright

Run `python .cursor/skills/verify-uduzgak/scripts/verify.py --feature board`.
Create the fixture through the UI, select Board, change the card status, verify focus on the moved card, and reject the first Undo write in the disposable browser context. Check the error, unchanged status and stored data, then restore writes and retry Undo. Drag the Task into Doing and verify status and Undo. Set a due date to invalidate that Undo, enable daily recurrence, and complete the Task. Verify no Undo is offered, the stored Workspace contains two occurrences with distinct statuses, and both remain after reload.

## Gotchas

- Expand Dates on a Board card to edit the start and due dates.

- Undo reverses a verified simple status change, not an entire activity transaction.
- Automation or recurrence can make a status change non-reversible.
- A later Workspace mutation invalidates the receipt; view preferences alone do not.
