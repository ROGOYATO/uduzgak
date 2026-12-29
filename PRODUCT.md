# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

People organizing projects and tasks in a workspace on their own device.
Authenticated accounts, remote team membership and role-based collaboration
are not implemented; the application must not imply they exist.

## Product Purpose

Make project and task work easy to navigate, edit and review. The primary
workflow starts from a project and its tasks, not a dashboard of statistics.
A single sidebar organizes projects, lists and text pages in folders. Team channels support chat, shared files and in-app Meet audio and video.

## Positioning

The workspace runs locally without an account or mandatory backend. Local
task and page edits remain on the device unless the user explicitly exports a backup or
stages and uploads selected encrypted Task fields. Remote previews are manual,
authenticated and non-applying. Team names are self-reported. Team messages and files are shared through a separate keyed service.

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

- Project and task work comes first; management and configuration support it.
- Keep task editing contextual and progressive rather than displaying every
  available operation at once.
- Preserve local ownership, explicit network actions and recoverable errors.
- Use one consistent interaction contract across all Task views.
- Keep keyboard, touch and narrow-screen operation real, not decorative.
