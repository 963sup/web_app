# Context: Discussions (`src/modules/discussions`)

## Purpose
Own repository-scoped numbered discussions, categories, lock state, Q&A accepted answers, and replies.

## Owns
- Concepts: `discussion`, `discussion-comment`.
- `discussions` — keyed by `${repositoryId}_${number}`.
- `discussionComments` — reply records keyed by UUID v4 `id`.
- **Publishes**: `discussions/discussion-activity.events`.

## Decides
- `discussion` — categorization, locking, editing rights, reply eligibility, and Q&A answer selection.

## Consumes
- `collaboration/repository-access.ports`
- `identity/directory.ports`

## Invariants
- Monotonic per-repository numbering (`#1, #2, #3`) allocated transactionally via `platform/execution/sequence.contract` (`repo:${repositoryId}:discussion`); numbers are never reused.
- Every read and write authorizes through `collaboration/repository-access.ports` in the same transaction.
- Categories are `general`, `qna`, `ideas`, and `announcements`.
- Moderation (`write` or `admin`) is required to create/move into `announcements`, lock/unlock threads, comment on locked threads, or edit another author's discussion.
- Authors or moderators may edit a discussion; Q&A accepted answers (`answerCommentId`) apply only to `qna` threads and reference a comment belonging to that discussion.

## Rejected Transitions
- Authorizing without `collaboration/repository-access.ports` in the current transaction.
- Non-moderators creating/editing `announcements`, locking/unlocking threads, replying to locked threads, or editing another user's discussion.
- Setting an accepted answer on a non-`qna` discussion or pointing to a foreign/nonexistent comment.
- Reusing discussion numbers or bypassing `platform/execution/sequence.contract`.

## Failure Semantics
- Sequence allocation commits inside the creation transaction so aborted writes never issue duplicate `#N` numbers.

## Verification
- `tests/oracles/discussions.test.ts`
- `pnpm test`

## [七層功能分配](../../../ARCHITECTURE.md#seven-scopes)

討論、回覆及答案留在來源庫。團隊席位不取代有效庫權。未來知識引用不得擴大原討論的讀取範圍。
