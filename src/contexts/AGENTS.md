# Business Contexts (`src/contexts`)

## Role

Bounded business domains that own authoritative facts (`owns`), policy decisions (`decides`), aggregates, use cases, public contracts, and outbound persistence adapters.

## Rules

- Register `purpose`, `owns`, `decides`, and `consumes` in `architecture.config.mjs` before adding a context's first use case.
- Keep `domain/` and `application/` flat (no subdirectories). Name `domain/` files as `<context>-<name>.<role>.ts` using roles `aggregates`, `entities`, `value-objects`, `policies`, `specifications`, `services`, `factories`, `repositories`, `events`, or `exceptions`; name `application/` files by concept and role suffix (`*.command.ts`, `*.query.ts`, `*.handler.ts`, `*.workflow.ts`).
- Register each decision slug once in `decides`; its `application/<slug>.command.ts` and `domain/<context>-<slug>.policies.ts` may each exist at most once.
- Declare every cross-context dependency in `consumes` using `*.query`, `*.command`, `*.projection`, or `*.integration-event` contracts, and translate foreign types at the consumer boundary.
- Keep `domain/` pure; `application/` orchestrates ports and rechecks mutable authorization/freshness facts inside write transactions; `adapters/outbound/` owns persistence mapping and snapshot validation.
- Every activated context must include `AGENTS.md` with sections: `Registry`, `Data Ownership`, `Vocabulary & Invariants`, `Rejected Transitions`, and `Verification`.
- Instantiate only layers required by the vertical slice; test each rejected transition and boundary threshold against independent expected outcomes.

## Must Not

- Import `platform/` from `domain/`, `contracts/`, or `ports/` (only `application/` and `adapters/` may `import type` from `platform/*/*.contract.ts`).
- Read or write another context's Firestore collections directly.
- Re-export another context's private model or forward external contracts through a context's own `contracts/` barrel.
- Create duplicate repository interfaces for the same operation.

## Verification

- `pnpm check:architecture`
- `pnpm test` and `pnpm firebase:exec 'pnpm test:integration'`
