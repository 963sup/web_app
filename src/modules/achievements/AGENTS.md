# Context: Achievements (`src/modules/achievements`)

## Purpose
Project event-driven achievement badges, progress, and idempotency receipts from committed upstream activity.

## Owns
- Concepts: `achievement-grant`, `achievement-progress`, `achievement-receipt`.
- `achievementGrants` — monotonic per-account achievement state keyed by `${accountId}_${slug}`.
- `achievementReceipts` — idempotency receipts keyed by `${slug}_${accountId}_${entityKey}`.

## Decides
- `award` — deterministic badge unlocks and tier progression strictly from upstream events.

## Consumes
- `issues/issue-activity.events`
- `identity/directory.ports`

## Invariants
- Read-only to clients: no client-callable command can unlock or mutate achievements.
- Tiers and `unlockedAt` timestamps never regress.
- `quickdraw` requires `previousState === 'open'`, `issueState === 'closed'`, and `0 <= occurredAt - issueCreatedAt <= 300_000`.
- `issue-closer` advances across tiers `[2, 16, 128]`.
- Pull Request achievements (`Pull Shark`, `YOLO`) stay omitted until a `pull-requests` context exists.

## Rejected Transitions
- Triggering awards from client commands or uncommitted state.
- Re-awarding an achievement via event replay or issue reopen/reclose farming.
- Regressing unlocked tier or overwriting an earlier `unlockedAt`.

## Failure Semantics
- Receipt keys (`${slug}_${accountId}_${entityKey}`, using `repositoryId_issueNumber`) guarantee idempotent no-op handling across duplicate event deliveries and reopen/reclose cycles.

## Verification
- `tests/oracles/achievements.test.ts`
- `pnpm test`

## [七層功能分配](../../../ARCHITECTURE.md#seven-scopes)

成就進度與徽章歸帳號。事件來源庫保有內容權限，展示成就不授予庫存取權。
