# Context: Issues (`src/modules/issues`)

## Purpose
Own repository-scoped numbered issues, milestones, assignees, sub-issues, dependencies, and comments.

## Owns
- Concepts: `issue`, `issue-comment`, `milestone`, `issue-relation`.
- `issues` — keyed by `${repositoryId}_${number}`.
- `issueReactions` — one thumbs-up or heart per issue, actor and kind. Readers may change only their own reactions on unarchived repositories.
- `issueComments` — immutable comment records keyed by UUID v4 `id`.
- `issueLabels` — repository label names, six-digit hex colors and optional descriptions (100 characters). Write access is required for catalog changes. Renames and deletions update assigned issues atomically.
- `milestones` — repository milestone aggregates.
- `issueSublinks` — parent/child sub-issue links.
- `issueDependencies` — blocking/blocked-by dependency edges.
- **Publishes**: `issues/issue-access.ports`, `issues/issue-activity.events`.

## Decides
- `issue` — creation, editing, state transitions (`open` / `closed` with reason `completed` / `not_planned`), labels, assignees, and comment access.
- `milestone` — milestone lifecycle.
- `issue-relation` — sub-issue and dependency edges.

## Consumes
- `collaboration/repository-access.ports`
- `identity/directory.ports`

## Invariants
- Monotonic per-repository numbering (`#1, #2, #3`) allocated transactionally via `platform/execution/sequence.contract` (`repo:${repositoryId}:issue`); numbers are never reused.
- Every read and write authorizes through `collaboration/repository-access.ports` inside the same transaction.
- Use effective capabilities. Creation requires createIssue, state changes require triage, editing requires triage and editIssue. Archived repositories reject mutations.
- Title is 1–200 chars, body up to 8,000 chars, and labels are deduplicated canonical slugs (max 10).
- `issues/issue-access.ports` exposes authorized lookups so `project` never leaks private repository issues.

## Rejected Transitions
- Authorizing without `collaboration/repository-access.ports` in the current transaction.
- Creating, editing, or transitioning issue state with read-only permission.
- Reusing issue numbers or bypassing `platform/execution/sequence.contract`.
- Empty/oversized titles, oversized bodies, or more than 10 labels.

## Failure Semantics
- Sequence allocation runs inside the issue creation transaction so failed writes never produce duplicate `#N` numbers.

## Verification
- `tests/oracles/issues.test.ts`
- `pnpm test`

## [七層功能分配](../../../ARCHITECTURE.md#seven-scopes)

兩種庫各自承載議題、關係及里程碑。團隊透過有效庫權參與。專案追蹤及個人工作清單不接管議題狀態。
