# Context: Notifications (`src/modules/notifications`)

## Registry

- **Purpose**: Own user notification inbox, thread subscriptions and channel delivery preferences
- **Owns**: `notification`, `subscription`, `notification-preference`
- **Decides**: `notification`, `subscription`
- **Consumes**: `issues/issue-activity.events`, `discussions/discussion-activity.events`, `collaboration/repository-access.ports`, `identity/channel-binding.ports`, `identity/directory.ports`
- **Publishes**: none

## Data Ownership

- `notifications` — thread-coalesced inbox notifications keyed by `${recipientId}_${threadKind}_${repositoryId}_${threadNumber}`
- `notificationSubscriptions` — repository and thread subscriptions keyed by `${accountId}_repo_${repositoryId}` or `${accountId}_${threadKind}_${repositoryId}_${threadNumber}`
- `notificationPreferences` — per-account web/LINE/Telegram delivery preferences keyed by `${accountId}`

## Vocabulary & Invariants

- Each `(recipientId, threadKind, repositoryId, threadNumber)` owns at most one inbox thread notification; new activity with a distinct `sourceEventId` updates the reason/summary, clears `readAt`/`doneAt`, and bumps `updatedAt`, while replaying the same `sourceEventId` is an idempotent no-op.
- Notification inbox mutations (`markRead`, `markUnread`, `markDone`, `markAllRead`) and preference updates are strictly scoped to the owning account (`canNotification`, `canManagePreference`).
- Subscription reads and mutations require valid repository read access via `collaboration/repository-access.ports` (`canSubscription`) inside the current transaction.
- Activity fan-out (`issues/*`, `discussions/*`) re-verifies each candidate recipient's account eligibility and repository read access via `collaboration/repository-access.ports` before persisting any notification or enqueuing channel delivery.
- Inbox listing and unread counts re-verify repository access via `collaboration/repository-access.ports` so notifications for revoked private repositories never leak.
- Precedence rules: `muteSelf` suppresses self-authored activity; thread `ignored` overrides mentions, assignments, and repository watches; repository `ignored` mutes unless the thread is explicitly `watching`; `participatingOnly` suppresses passive repository watches while preserving direct assignments, mentions, participation, and explicit thread watches.
- External channel delivery (LINE / Telegram) queries `identity/channel-binding.ports`, requires an active account, respects channel toggles and quiet hours `[quietHoursStart, quietHoursEnd)` in UTC, and writes deterministic idempotent `OutboxEvent` entries via `platform/execution/outbox.contract`.

## Rejected Transitions

- Reading or mutating another user's notifications or delivery preferences.
- Marking an already `done` notification back to `unread` without new thread activity.
- Subscribing to or viewing subscriptions for a repository without current repository read permission.
- Invalid subscription states, non-positive thread numbers, or malformed quiet hours (`start` without `end`, out of `0..23`, or `start === end`).
- Delivering notifications or channel dispatches to inactive accounts or recipients without current repository read access.
- Treating corrupted persisted notification, subscription, or preference snapshots as missing.

## Verification

- `tests/oracles/notifications.test.ts`
- Run `pnpm check:architecture` and `pnpm test`
