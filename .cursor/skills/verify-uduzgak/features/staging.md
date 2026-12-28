# Local encrypted Task staging

## Sub-features

- Select a Task and field for local encryption.
- Inspect encrypted outbox count without uploading or modifying Workspace data.

## How to get to it (user POV)

Open Data & sync → Encrypted sharing → Prepare changes. Use `Local staging room ID`, `Local staging encryption key`, `Task to share`, and `Stage encrypted changes`. Select `Check local encrypted queue` afterward.

## Driving it with Playwright

Run `python .cursor/skills/verify-uduzgak/scripts/verify.py --feature staging`.
Create the normal fixture through the UI. Use the synthetic `a` and `b` repeated 64 times as room and secret, select the Task by its visible title, and stage the default `title` field. Verify `1 encrypted change staged locally.` then inspect the queue and verify `1 encrypted changes pending locally.` Compare persisted Workspace before/after and inspect the request log: only local GET resource requests are permitted. Capture the resulting UI.

## Gotchas

- Never use real Room credentials. The harness creates its own disposable IndexedDB context.
- Local staging is not remote upload or remote Apply. No external server is needed; a non-local request or write request is a failure.
