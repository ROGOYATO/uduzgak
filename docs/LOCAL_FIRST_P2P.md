# Local-first and peer-to-peer storage RFC

Status: local-first Workspace and manual encrypted Room staging/upload/preview implemented; complete peer-to-peer synchronization remains proposed.

## Product objective

Uduzgak stores the Workspace and preferences in IndexedDB without a mandatory account, central application database or continuous network connection.

## Design direction

1. Keep Workspace and preference imports atomic. Use explicit JSON export and import for transfers between installations.
2. Keep encrypted Room packets and clocks separate from the Workspace and opt-in recovery copies.
3. Current Room changes are authenticated scalar registers. For full collaboration, evaluate a CRDT document layer; do not copy entire Workspace snapshots as last-writer-wins data.
4. Use authenticated peer identities and encrypted transport, with capability-based authorization for shared workspaces. WebRTC alone is not an application authorization scheme.
5. Treat discovery/signaling and TURN relay as optional infrastructure. P2P connections may fail on restricted networks, and no online peer implies no remote availability.
6. Maintain durable local change history, snapshots, export/import and a conflict recovery interface. Peer acknowledgements must not be equated with durable backups.
7. Never expose imported plaintext backup contents to unknown peers, trackers, or signaling services.
8. Keep multi-device merge logic separate from React components and view preferences.

## Minimum acceptance tests before enabling sync

- Stale tabs cannot silently overwrite newer local revisions.
- Two offline peers can independently edit different tasks and converge after reconnecting.
- Two peers editing the same scalar field converge deterministically under documented conflict rules.
- Deletion versus concurrent edit is handled without accidental resurrection or silent loss.
- Duplicate, reordered and replayed changes are idempotent.
- Unauthorized peers cannot read workspace contents, write changes, or issue invitations.
- Peer loss, expired signaling, denied storage quota and interrupted migrations preserve recoverable local data.
- Import/export round trips preserve all supported entities including relationships, goals, documents and automation rules.

## Remaining delivery stages

1. Finish UI accessibility, global layout and data integrity checks.
2. Exercise local recovery under storage pressure and interrupted writes.
3. CRDT model adapter with two-peer simulation tests.
4. Encrypted invite and identity flow.
5. WebRTC transport with offline recovery, optional signaling and relay.
6. Opt-in collaborative UI, conflict history and diagnostic status.

## Non-goals

No generic torrent seeding of private Workspace data. No requirement to run a central SQL database. No claim of guaranteed 24/7 access when all peer devices are offline. No forced rewrite of current local data.
