# Context: Discussions (`src/contexts/discussions`)

## Registry

- **Purpose**: Own repository-scoped numbered discussions, Q&A answers and replies
- **Owns**: `discussion`, `discussion-comment`
- **Decides**: `discussion`
- **Consumes**: `collaboration/repository-access.ports`
- **Publishes**: none

## Data Ownership

- `discussions` — discussion aggregates keyed by `${repositoryId}_${number}`
- `discussionComments` — reply records keyed by UUID v4 `id`

## Vocabulary & Invariants

- Each repository owns a monotonic discussion sequence (`#1, #2, #3`) allocated inside the transaction via `platform/execution/sequence.contract` (`repo:${repositoryId}:discussion`); numbers are never reused.
- Every read and write authorizes through `collaboration/repository-access.ports` inside the same transaction.
- Categories are `general`, `qna`, `ideas`, and `announcements`.
- Moderation (`write` or `admin` permission) is required to post or move into `announcements`, lock/unlock threads, and edit another author's discussion.
- Authors or moderators may edit a discussion; Q&A accepted answers apply only to `qna` discussions and must reference a comment belonging to that discussion.

## Rejected Transitions

- Authorizing without `collaboration/repository-access.ports` in the current transaction.
- Non-moderators creating/editing `announcements` discussions, locking/unlocking threads, or commenting on locked threads.
- Non-authors without moderation permission editing a discussion.
- Marking an accepted answer on a non-`qna` discussion or referencing a foreign/nonexistent comment.
- Reusing discussion numbers or bypassing `platform/execution/sequence.contract`.

## Verification

- `tests/oracles/discussions.test.ts`
- Run `pnpm test`
