# Business Contexts (`src/contexts`)

## Role

Bounded business domains that own authoritative facts (`owns`), policy decisions (`decides`), aggregates, use cases, public contracts, and outbound persistence adapters.

## Rules

- Register `purpose`, `owns`, `decides`, and `consumes` in `architecture.config.mjs` before adding a context's first use case.
- Keep `domain/`, `application/`, `adapters/`, and `presentation/` flat (no subdirectories), with every file prefixed by `<context>-`:
  - `domain/<context>-<name>.{aggregates|entities|value-objects|policies|specifications|services|factories|repositories|events|exceptions}.ts`
  - `application/<context>-<name>.{commands|queries|sagas|event-handlers|dtos|mappers|services|ports|validators}.ts`
  - `adapters/<context>-<name>.{inbound|outbound}.ts`
  - `presentation/<context>-<name>.{components.tsx|hooks.ts|query-options.ts|schemas.ts}`
- Register each decision slug once in `decides`; its `application/<context>-<slug>.commands.ts` and `domain/<context>-<slug>.policies.ts` may each exist at most once.
- Declare every cross-context dependency in `consumes` using `*.query`, `*.command`, `*.projection`, or `*.integration-event` contracts, and translate foreign types at the consumer boundary.
- Keep `domain/` and `application/*.ports.ts` pure; `application/` orchestrates ports and rechecks mutable authorization/freshness facts inside write transactions; `adapters/*.outbound.ts` owns persistence mapping and snapshot validation; `presentation/` stays client-safe (no `domain/`, `application/`, `adapters/`, `infrastructure/`, or `.server.` imports).
- Every activated context must include `AGENTS.md` with sections: `Registry`, `Data Ownership`, `Vocabulary & Invariants`, `Rejected Transitions`, and `Verification`.
- Instantiate only layers required by the vertical slice; test each rejected transition and boundary threshold against independent expected outcomes.

## Must Not

- Import `platform/` from `domain/`, `contracts/`, or `application/*.ports.ts` (only `application/`, `adapters/`, and `presentation/` may `import type` from `platform/*/*.contract.ts`).
- Import `domain/`, `application/`, `adapters/`, `infrastructure/`, `composition/`, or `.server.` files from `presentation/`.
- Read or write another context's Firestore collections directly.
- Re-export another context's private model or forward external contracts through a context's own `contracts/` barrel.
- Create duplicate repository interfaces for the same operation.

## Verification

- `pnpm check:architecture`
- `pnpm test` and `pnpm firebase:exec 'pnpm test:integration'`
