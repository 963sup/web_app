# Context: Notifications (`src/modules/notifications`)

## Purpose
Own user notification inbox, thread/repository subscriptions, and channel delivery preferences across Web, LINE, and Telegram.

## Owns
- Concepts: `notification`, `subscription`, `notification-preference`.
- `notifications` — thread-coalesced inbox items keyed by `${recipientId}_${threadKind}_${repositoryId}_${threadNumber}`.
- `notificationSubscriptions` — keyed by `${accountId}_repo_${repositoryId}` or `${accountId}_${threadKind}_${repositoryId}_${threadNumber}`.
- `notificationPreferences` — per-account delivery settings keyed by `${accountId}`.

## Decides
- `notification` — inbox coalescing, read/unread/done state, and preference/quiet-hour routing.
- `subscription` — repository/thread watch precedence rules.

## Consumes
- `issues/issue-activity.events`
- `discussions/discussion-activity.events`
- `collaboration/repository-access.ports`
- `identity/channel-binding.ports`
- `identity/directory.ports`

## Invariants
- One inbox thread notification per `(recipientId, threadKind, repositoryId, threadNumber)`; new `sourceEventId` updates reason/summary, clears `readAt`/`doneAt`, and bumps `updatedAt`.
- Inbox mutations (`markRead`, `markUnread`, `markDone`, `markAllRead`) and preference updates are strictly scoped to the owning account (`canNotification`, `canManagePreference`).
- Subscription reads/mutations, fan-out, cursor-based inbox listing (updatedAt DESC, id ASC), and unread counts re-verify live repository read access via `collaboration/repository-access.ports` so revoked private repositories never leak.
- Precedence: `muteSelf` suppresses self-authored activity; thread `ignored` overrides mentions, assignments, and repo watches; repo `ignored` mutes unless the thread is explicitly `watching`; `participatingOnly` suppresses passive repo watches while keeping direct assignments, mentions, participation, and explicit thread watches.
- External delivery (LINE/Telegram) queries `identity/channel-binding.ports`, requires an active account, respects channel toggles and UTC quiet hours `[quietHoursStart, quietHoursEnd)`, and enqueues deterministic idempotent `OutboxEvent` records via `platform/execution/outbox.contract`.

## Rejected Transitions
- Reading or mutating another user's notifications or delivery preferences.
- Marking a `done` notification back to `unread` without new thread activity.
- Subscribing to or viewing subscriptions without current repository read permission.
- Invalid subscription states, non-positive thread numbers, or malformed quiet hours (`start` without `end`, outside `0..23`, or `start === end`).
- Delivering notifications or channel dispatches to inactive accounts or recipients lacking current repository read access.

## Failure Semantics
- Replaying the same `sourceEventId` is an idempotent no-op.
- Outbox enqueue uses deterministic event IDs for safe retry without duplicate dispatches.
- Corrupted notification, subscription, or preference snapshots fail closed (never treated as missing).

## Verification
- `tests/oracles/notifications.test.ts`
- `pnpm check:architecture` and `pnpm test`

## [七層功能分配](../../../ARCHITECTURE.md#seven-scopes)

收件匣及偏好屬帳號，事件來自庫。訂閱不能取代來源授權，撤權後不得透過投遞洩漏受限內容。
