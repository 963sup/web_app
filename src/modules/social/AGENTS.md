# Context: Social (`src/modules/social`)

## Registry

- **Purpose**: Own personal account follow graph and materialized follower/following counts
- **Owns**: `follow`, `social-counter`
- **Decides**: `follow`
- **Consumes**: `identity/directory.ports`

## Data Ownership

- `socialFollows` — directed follow edges keyed by `${followerId}_${followeeId}`
- `socialCounters` — materialized `{ followerCount, followingCount }` keyed by `${accountId}`

## Vocabulary & Invariants

- Only eligible personal accounts resolved via `identity/directory.ports` may be followed.
- Self-follow is strictly rejected (`assertCanFollow`).
- Follow/unfollow transitions are idempotent: repeating `follow` or `unfollow` never double-increments or underflows counters.
- All reads (edge + both counters) execute before writes inside the same Firestore transaction.
- Counters are always non-negative safe integers.

## Verification

- `tests/oracles/social.test.ts`
- Run `npm run test`
