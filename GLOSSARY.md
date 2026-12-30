# uduzgak

A local-first project and task management domain with explicit, opt-in sharing of selected Task fields between replicas.

## Language

**Workspace**:
Internal storage for the local folder tree, lists, tasks and settings. The interface uses a single **/** root. A stored Project represents a standalone list and a stored TaskList represents a section.

**Room**:
A separately identified sharing space for encrypted **Register changes**. A Room has one fixed **Room encryption key** for its lifetime.
_Avoid_: Workspace, project

**Room encryption key**:
The shared secret that authenticates and protects a **Room**'s changes. Choosing a new key creates a different Room.
_Avoid_: Room access token

**Register change**:
An identified operation on a scalar field of a Task, ordered by its actor and logical clock. It is not itself an edit to the local **Workspace**.

**Remote preview**:
An explicit request to retrieve and compare authenticated **Room** changes with the local **Workspace**. It displays proposed edits without applying them or claiming an unavailable remote source is current.
_Avoid_: Automatic sync, Apply
