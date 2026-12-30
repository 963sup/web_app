# Context: Project (`src/modules/project`)

## Purpose
Own owner-scoped cross-repository numbered planning projects, custom fields, iterations, and tracked draft/linked-issue items.

## Owns
- Concepts: `project`, `project-item`, `project-field`.
- `projects` — keyed by `${ownerKind}:${ownerId}:${number}`.
- `projectItems` — `draft` and `issue` items (`todo`, `in_progress`, `done`) with typed `fieldValues`, keyed by UUID v4 `id`.
- `projectFields` — custom field definitions (`text`, `number`, `date`, `single_select`, `iteration`) keyed by UUID v4 `id`.

## Decides
- `project` — project creation, item membership, status transitions, and dual-authorized issue redaction.
- `project-field` — field schemas, option whitelists, and iteration intervals.

## Consumes
- `organization/access.ports`
- `issues/issue-access.ports`
- `collaboration/repository-access.ports`
- `identity/directory.ports`

## Invariants
- Monotonic per-owner numbering (`#1, #2, #3`) allocated transactionally via `platform/execution/sequence.contract` (`owner:${ownerKind}:${ownerId}:project`); numbers are never reused.
- Personal projects require `ownerId === actor`; organization projects require active membership via `organization/access.ports`.
- Custom fields (`<= 20` per project) enforce unique names per project, typed values, whitelisted `single_select` option IDs (`<= 30`), and non-overlapping `iteration` intervals `[startDate, startDate + durationDays)` (`<= 50`).
- **Dual authorization**: linking or viewing an `issue` item rechecks live issue read access via `issues/issue-access.ports` for the current actor.

## Rejected Transitions
- Accessing another user's personal project or an organization project without active membership.
- Linking a repository issue the actor cannot read via `issues/issue-access.ports`.
- Exposing unredacted issue titles, states, field values, or references to unauthorized viewers.
- Creating duplicate field names, overlapping iterations, invalid field values, or invalid item status transitions.
- Bypassing `platform/execution/sequence.contract`.

## Failure Semantics
- Viewers lacking read access to a linked repository receive a redacted placeholder (`redacted: true`, `issueRef: null`, `fieldValues: {}`) so private issues never leak.

## Verification
- `tests/oracles/projects.test.ts`
- `pnpm test`
