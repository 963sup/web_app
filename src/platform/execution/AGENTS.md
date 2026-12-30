# Context: Platform — Execution (`src/platform/execution`)

## Purpose
Shared provider-neutral execution primitives: monotonic sequences, Bot replay/group slots, idempotency guards, transactional outbox, and sliding-window rate limits.

## Owns
- `sequence.*` — monotonic per-scope counters (`counters`).
- `bot.port.ts` — Bot replay receipts and group binding slots (`botReceipts`, `botGroups`).
- `idempotency.*` — SHA-256 `(scope, actorId, requestKey)` at-most-once receipts and canonical intent fingerprints (`idempotencyReceipts`).
- `outbox.*` — transactional event enqueue and exponential-backoff/dead-letter delivery (`outboxEvents`).
- `rate-limit.*` — exact integer two-window sliding counter limiter with deterministic `retryAfterMs` (`rateLimits`).

## Decides
- Replay detection, counter monotonicity, backoff/dead-letter transitions, and rate-limit window decisions.

## Consumes
- `request/*.contract.ts` only.

## Invariants
- Modules import `*.contract.ts` only via `import type`; `*.port.ts` and `*.server.ts` stay internal to infrastructure and trusted wiring.
- Business authorization and domain transitions remain in the owning module.

## Rejected Transitions
- Building generic workflow engines or embedding business authorization rules inside execution helpers.
- Importing `*.port.ts` or `*.server.ts` from `src/modules/`.

## Failure Semantics
- Idempotency rejects conflicting intent fingerprints for the same `(scope, actorId, requestKey)`.
- Outbox guarantees atomic transactional enqueue with at-least-once delivery, retry backoff, and terminal dead-lettering.
- Rate limiter returns deterministic integer `retryAfterMs` on rejection.

## Verification
- `pnpm check:architecture`
- `pnpm test` (`tests/unit/platform-foundations.test.ts`, `tests/oracles/platform-foundations.test.ts`, `tests/unit/bot.test.ts`)
