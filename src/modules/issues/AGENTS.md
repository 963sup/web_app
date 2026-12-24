# Context: Issues (`src/contexts/issues`)

## Registry

- **Purpose**: Own repository-scoped numbered issues and discussion comments
- **Owns**: `issue`, `issue-comment`
- **Decides**: `issue`
- **Consumes**: `collaboration/repository-access.ports`
- **Publishes**: `issues/issue-access.ports` (`application/issues-issue-access.ports.ts`)

## Data Ownership

- `issues` — issue aggregates keyed by `${repositoryId}_${number}`
- `issueComments` — immutable comment records keyed by UUID v4 `id`

## Vocabulary & Invariants

- Each repository owns a monotonic issue sequence (`#1, #2, #3`) allocated inside the transaction via `platform/execution/sequence.contract` (`repo:${repositoryId}:issue`); numbers are never reused.
- Every read and write authorizes through `collaboration/repository-access.ports` inside the same transaction.
- Any actor with repository read access may list, view, and comment; creating, editing, and changing state (`open` / `closed` with reason `completed` / `not_planned`) require `write` or `admin` permission.
- Title is 1–200 chars, body is up to 8,000 chars, and labels are deduplicated canonical slugs (max 10).
- `issues/issue-access.ports` exposes authorized issue lookups to `project` so private repository issues never leak.

## Rejected Transitions

- Authorizing without `collaboration/repository-access.ports` in the current transaction.
- Creating, editing, or transitioning issue state with read-only repository permission.
- Reusing issue numbers or bypassing `platform/execution/sequence.contract` (never import `*.port.ts` from a context).
- Empty/oversized titles, oversized bodies, or more than 10 labels.

## Verification

- `tests/oracles/issues.test.ts`
- Run `pnpm test`
