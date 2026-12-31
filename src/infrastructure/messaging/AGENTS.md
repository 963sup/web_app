# Context: Infrastructure — Messaging (`src/infrastructure/messaging`)

## Purpose
Reserved server-only queue transport adapter (no source files yet; `@upstash/qstash` is not installed).

## Owns
- QStash queue transport adapter (`*.server.ts`).

## Decides
- Technical enqueue, acknowledgement, and transport retry mechanics.

## Consumes
- Peer infrastructure: `http` only (`serverOnly: true`).
- Explicit delivery functions and config injected at trusted composition boundaries.

## Invariants
- Keep business idempotency, replay receipts, and state transitions inside the consuming module.

## Rejected Transitions
- Embedding domain policies inside queue transport helpers.

## Failure Semantics
- At-least-once queue delivery is assumed; consumers must enforce idempotency and replay safety on duplicate deliveries.

## Verification
- `pnpm check:architecture` and `pnpm test`
