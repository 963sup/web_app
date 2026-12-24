# Platform: Execution (`src/platform/execution`)

## Role

Shared provider-neutral execution mechanisms across contexts: monotonic sequences (`sequence.*`), Bot state (`bot.port.ts`), idempotency/replay guards (`idempotency.*`), transactional outbox (`outbox.*`), and sliding-window rate limits (`rate-limit.*`).

## Rules

- `sequence.contract.ts` / `sequence.port.ts` — monotonic per-scope counters (`counters`).
- `bot.port.ts` — Bot replay receipts and group binding slots (`botReceipts`, `botGroups`).
- `idempotency.contract.ts` / `idempotency.port.ts` / `idempotency.server.ts` — at-most-once execution guard using SHA-256 `(scope, actorId, requestKey)` keys and canonical intent fingerprints (`idempotencyReceipts`).
- `outbox.contract.ts` / `outbox.port.ts` / `outbox.server.ts` — atomic transactional event enqueue + retry/exponential-backoff/dead-letter batch delivery (`outboxEvents`).
- `rate-limit.contract.ts` / `rate-limit.port.ts` / `rate-limit.server.ts` — exact integer two-window sliding counter rate limiter with deterministic `retryAfterMs` (`rateLimits`).
- Keep business authorization and domain state transitions with the owning business context.

## Must Not

- Build generic workflow engines or hide business authorization rules inside execution helpers.
- Import `*.port.ts` or `*.server.ts` from `src/contexts/` (contexts import `*.contract.ts` only via `import type`).
- Import external SDKs or `infrastructure/`.

## Verification

- `pnpm check:architecture`
- `pnpm test` (`tests/unit/platform-foundations.test.ts`, `tests/oracles/platform-foundations.test.ts`, `tests/unit/bot.test.ts`)
