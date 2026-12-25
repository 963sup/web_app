# Context: Discussions (`src/modules/discussions`)

## Registry

- **Purpose**: Own repository-scoped numbered discussions, Q&A answers and replies
- **Owns**: `discussion`, `discussion-comment`
- **Decides**: `discussion`
- **Consumes**: `collaboration/repository-access.ports`, `identity/directory.ports`
- **Publishes**: `discussions/discussion-activity.events` (`domain/discussions-discussion-activity.events.ts`)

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

## Domain reference

- **擁有事實與集合**：`discussions`（鍵 `repositoryId + '_' + number`）、`discussionComments`。消費：`collaboration/repository-access.ports`。
- **核心規則與交易**：
  - 擁有儲存庫範圍的單調遞增編號討論（`#1, #2, #3`）、分類（`general` / `qna` / `ideas` / `announcements`）、鎖定狀態、Q&A 最佳解答（`answerCommentId`）與回覆；編號經 `platform/execution/sequence.contract` 交易分配（scope `repo:<repositoryId>:discussion`），永不重用。
  - 所有讀寫皆於同一交易透過 `collaboration/repository-access.ports` 授權：`announcements` 分類建立／編輯、鎖定／解鎖與版主管理需寫入或管理權；鎖定後僅具管理／寫入權者可回覆；編輯討論限作者或具寫入／管理權者；Q&A 最佳解答僅適用於 `qna` 分類且須指向本討論的既有回覆。
- **驗證**：`tests/oracles/discussions.test.ts`。
