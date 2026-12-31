# Context: Social (`src/modules/social`)

## Purpose
Own personal follows and counters, plus separate organization follows.

## Owns
- `organizationFollows` — member to organization edges with follow time. Never grant access or affect personal counts.
- Concepts: `follow`, `social-counter`.
- `socialFollows` — directed follow edges keyed by `${followerId}_${followeeId}`.
- `socialCounters` — materialized `{ followerCount, followingCount }` keyed by `${accountId}`.

## Decides
- `follow` — follow/unfollow eligibility and counter deltas.

## Consumes
- `identity/directory.ports`

## Invariants
- Personal follows: only eligible personal accounts resolved via `identity/directory.ports` may be followed.
- All reads (edge + both counters) execute before writes inside the same Firestore transaction.
- Counters remain non-negative safe integers.

## Rejected Transitions
- Self-follow (`assertCanFollow`).
- Following ineligible or nonexistent accounts.

## Failure Semantics
- Follow/unfollow transitions are idempotent: repeating `follow` or `unfollow` never double-increments or underflows counters.

## Verification
- `tests/oracles/social.test.ts`
- `pnpm test`

## [七層功能分配](../../../ARCHITECTURE.md#seven-scopes)

追蹤是帳號間的關係，不授予任何會籍或私有庫存取權。庫收藏沿用 Collaboration 的操作邊界。
