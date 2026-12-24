# Infrastructure: Redis (`src/infrastructure/redis`)

## Role

Server-only cache and rate-limiting client wiring (`@upstash/redis`).

## Rules

- Use `*.server.ts` filenames only (`serverOnly: true`, `uses: []`).
- Define explicit TTL, key namespace scope, and outage/fallback behavior before caching any value.
- Keep critical writes and durable idempotency receipts inside the owning Firestore transaction.

## Must Not

- Expose Redis credentials or clients to browser code.
- Use cache state as an authoritative authorization source.

## Verification

- `pnpm check:architecture` and `pnpm test`
