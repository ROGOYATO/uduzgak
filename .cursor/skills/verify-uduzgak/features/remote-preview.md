# Remote preview

- Create a Project and Task using the UI in a disposable browser context.
- Intercept only the exact local encrypted download URL. Generate a synthetic authenticated packet for the new Task using the production envelope code. No live relay or real credentials are involved.
- Open Data & sync → Encrypted sharing → Preview changes. Submit the Room preview with the correct key; confirm the proposed title appears and the persisted Workspace is unchanged.
- Inspect the dedicated IndexedDB store read-only: the only retained entry is the original ciphertext under the opaque packet ID.
- Reload, return an empty remote response and verify the cached changes still require the correct key. A wrong key must clear the preview and show an error. With the correct key, a subsequent source failure must also clear the preview.
- Retain screenshots, request evidence, ARIA snapshots and the synthetic encrypted storage observation.

Run `python .cursor/skills/verify-uduzgak/scripts/verify.py --feature remote-preview`.
