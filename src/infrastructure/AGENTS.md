# Context: Infrastructure (`src/infrastructure`)

## Purpose
External provider SDKs, environment parsing, observability sinks, and technical implementations of `platform/*/*.port.ts`.

## Owns
- Technical client/transport adapters across the areas registered in `architecture.config.mjs` (`infrastructure`, currently including `ai`).

## Decides
- Runtime split (`*.server.ts` vs `*.client.ts`, respecting `serverOnly` flags) and provider SDK encapsulation.

## Consumes
- `platform/*/*.port.ts` strictly via `import type`.
- Only self files plus peer areas declared in `uses` inside `architecture.config.mjs`.

## Invariants
- Keep modules flat within each area.
- Keep business collection names, domain mappers, and authorization inside the owning module's `adapters/*.outbound.ts`; only registered technical ledgers and runtime primitives (`aiUsage`, `aiReservations`, `sessions`, `auditLogs`, `outboxEvents`, `rateLimits`, `idempotencyReceipts`, `counters`, `botReceipts`, `botGroups`) live in `infrastructure/firebase/`.
- Inject configuration and cross-provider dependencies at trusted composition boundaries.
- Adding a new area requires registering runtime, `uses`, and `sdk` in `architecture.config.mjs`, writing its `AGENTS.md`, and adding valid + rejected cases in `tests/contracts/architecture.test.mjs`.

## Rejected Transitions
- Importing `modules/`, `interfaces/`, or unregistered peer infrastructure areas.
- Exposing Admin SDKs or server credentials to browser/client modules.

## Failure Semantics
- Provider adapters normalize or propagate technical errors without leaking credentials or raw payloads.
- Critical durability and business idempotency remain inside the owning module's Firestore transaction.

## Verification
- `pnpm check:architecture`
- `pnpm test` (`tests/unit/infrastructure.test.ts`, `tests/unit/providers.test.ts`)
- `pnpm firebase:exec 'pnpm test:integration'`
