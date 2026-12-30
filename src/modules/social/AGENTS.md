# Context: Social (`src/modules/social`)

## Purpose
Own the personal account follow graph and materialized follower/following counts.

## Owns
- Concepts: `follow`, `social-counter`.
- `socialFollows` — directed follow edges keyed by `${followerId}_${followeeId}`.
- `socialCounters` — materialized `{ followerCount, followingCount }` keyed by `${accountId}`.

## Decides
- `follow` — follow/unfollow eligibility and counter deltas.

## Consumes
- `identity/directory.ports`

## Invariants
- Only eligible personal accounts resolved via `identity/directory.ports` may be followed.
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
