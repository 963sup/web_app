# Context: Infrastructure — Redis (`src/infrastructure/redis`)

## Purpose
Server-only cache and rate-limiting client wiring (`@upstash/redis`).

## Owns
- Redis client initialization and cache/rate-limit key namespace conventions (`*.server.ts`).

## Decides
- TTL, key namespace scoping, and outage/fallback behavior for cached entries.

## Consumes
- None (`serverOnly: true`, `uses: []`).

## Invariants
- Define explicit TTL, namespace scope, and fallback behavior before caching any value.
- Keep critical writes and durable idempotency receipts in the owning Firestore transaction.

## Rejected Transitions
- Exposing Redis credentials or clients to browser code.
- Using cache state as an authoritative authorization source.

## Failure Semantics
- Cache outages must never corrupt authoritative state or bypass transactional authorization checks.

## Verification
- `pnpm check:architecture` and `pnpm test`
