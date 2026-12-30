# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

People organizing tasks, notes and files on their own devices or in teams.

## Product Purpose

Keep work in one folder tree rooted at **/**. A list opens its tasks directly. Shared folders use People for membership, permissions and requests. Shared chats support attachments and in-app Meet audio and video.

## Positioning

The workspace runs locally without an account or mandatory backend. Local
task and page edits remain on the device unless the user explicitly exports a backup or
stages and uploads selected encrypted Task fields. Remote previews are manual,
authenticated and non-applying. Shared folders use signed-in accounts. The local demo uses temporary guest names.

## Operating Context

The same workspace supports List, Board, Calendar and Timeline
views, with shared Task data and view-specific preferences. Users can work
without internet access. Backups, archived work, and optional Room transport
are distinct from routine task editing.

## Capabilities and Constraints

[FEATURES.md](FEATURES.md) is the authoritative implementation inventory.
The Workspace and preferences require IndexedDB. Recovery copies are optional
and local. Room sharing requires explicit user action.
The working product name is uduzgak. Name clearance and release
licensing remain open.

## Product Principles

- Lists and tasks come first. Management and configuration support them.
- Keep task editing contextual and progressive rather than displaying every
  available operation at once.
- Preserve local ownership, explicit network actions and recoverable errors.
- Use one consistent interaction contract across all Task views.
- Keep keyboard, touch and narrow-screen operation real, not decorative.
