# Context: Project (`src/contexts/project`)

## Registry

- **Purpose**: Own cross-repository numbered planning projects and tracked items
- **Owns**: `project`, `project-item`
- **Decides**: `project`
- **Consumes**: `organization/access.query`, `issues/issue-access.query`
- **Publishes**: none

## Data Ownership

- `projects` — project aggregates keyed by `${ownerKind}:${ownerId}:${number}`
- `projectItems` — tracked `draft` and `issue` items keyed by UUID v4 `id`

## Vocabulary & Invariants

- Each owner scope (`personal` account or `organization`) owns a monotonic project sequence (`#1, #2, #3`) allocated inside the transaction via `platform/execution/sequence.contract` (`owner:${ownerKind}:${ownerId}:project`); numbers are never reused.
- Personal projects require `ownerId === actor`; organization projects require active organization membership via `organization/access.query`.
- Tracked items have status `todo`, `in_progress`, or `done` and are either `draft` items or `issue` items linking a repository issue.
- **Dual authorization**: Linking or viewing an `issue` item rechecks live issue read access via `issues/issue-access.query` for the current actor. Unauthorized viewers receive a redacted placeholder (`redacted: true`, `issueRef: null`) so private repository issues never leak.

## Rejected Transitions

- Accessing another user's personal project or an organization project without active organization membership.
- Linking a repository issue that the actor cannot read via `issues/issue-access.query`.
- Exposing unredacted issue titles, states, or references to a viewer lacking read access to the linked repository.
- Invalid item status transitions, closed-project mutations where disallowed, or bypassing `platform/execution/sequence.contract`.

## Verification

- `tests/oracles/projects.test.ts`
- Run `pnpm test`
