# Context: Achievements (`src/modules/achievements`)

## Registry

- **Purpose**: Project event-driven achievement badges, progress and idempotency receipts
- **Owns**: `achievement-grant`, `achievement-progress`, `achievement-receipt`
- **Decides**: `award`
- **Consumes**: `issues/issue-activity.events`

## Data Ownership

- `achievementGrants` — monotonic per-account achievement state keyed by `${accountId}_${slug}`
- `achievementReceipts` — idempotency receipts keyed by `${slug}_${accountId}_${entityKey}`

## Vocabulary & Invariants

- Read-only to clients: no client-callable command can unlock or mutate achievements.
- Awards derive strictly from committed upstream domain events (`issues/issue-activity.events`).
- Receipt keys deduplicate both event replays and issue reopen/reclose farming (`repositoryId_issueNumber`).
- Tiers and `unlockedAt` timestamps never regress.
- `quickdraw` requires `previousState === 'open'`, `issueState === 'closed'`, and `0 <= occurredAt - issueCreatedAt <= 300_000`.
- `issue-closer` advances across tiers `[2, 16, 128]`.
- Pull Request achievements (`Pull Shark`, `YOLO`) are intentionally omitted until a `pull-requests` bounded context exists.

## Verification

- `tests/oracles/achievements.test.ts`
- Run `npm run test`
