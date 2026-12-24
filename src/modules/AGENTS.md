# Business Modules (`src/modules`)

## Role

Bounded business modules that own authoritative facts (`owns`), policy decisions (`decides`), aggregates, use cases, public contracts, adapters, client presentation, single-module DI/config, and module-scoped tests.

## Rules

- Register `purpose`, `owns`, `decides`, and `consumes` in `architecture.config.mjs` before adding a module's first use case.
- Keep `domain/`, `application/`, `adapters/`, `presentation/`, `infrastructure/`, and `tests/` flat (no subdirectories), with every file prefixed by `<module>-`:
  - `domain/<module>-<name>.{aggregates|entities|value-objects|policies|specifications|services|factories|repositories|events|exceptions}.ts`
  - `application/<module>-<name>.{commands|queries|sagas|event-handlers|dtos|mappers|services|ports|validators}.ts`
  - `adapters/<module>-<name>.{inbound|outbound}.ts`
  - `presentation/<module>-<name>.{components.tsx|hooks.ts|query-options.ts|schemas.ts}`
  - `infrastructure/<module>-<name>.{config|di|migrations}.ts`
  - `tests/<module>-<name>.{unit|integration|contract}.test.ts`
- Register each decision slug once in `decides`; its `application/<module>-<slug>.commands.ts` and `domain/<module>-<slug>.policies.ts` may each exist at most once.
- Declare every cross-module dependency in `consumes` using `*.ports` or `*.events` only (never `*.dtos` or any other foreign module file), and translate foreign types at the consumer boundary.
- Keep `domain/` and `application/*.{dtos,ports}.ts` pure; `application/` orchestrates ports and rechecks mutable authorization/freshness facts inside write transactions; `adapters/*.inbound.ts` owns single-module workspace/command dispatch and view shaping via registered `*.ports.ts`; `adapters/*.outbound.ts` owns persistence mapping and snapshot validation; `presentation/` owns all single-module UI views and stays client-safe; `infrastructure/*.di.ts` wires single-module dependencies for `composition/server`.
- Every activated module must include `AGENTS.md` with sections: `Registry`, `Data Ownership`, `Vocabulary & Invariants`, `Rejected Transitions`, and `Verification`.
- Instantiate only layers required by the vertical slice; test each rejected transition and boundary threshold against independent expected outcomes.

## Must Not

- Import `platform/` from `domain/` or `application/*.{dtos,ports}.ts` (only `application/` use cases, `adapters/`, `presentation/`, and `infrastructure/` may `import type` from `platform/*/*.contract.ts`).
- Import `domain/`, `application/` (except same-module `*.dtos.ts`), `adapters/`, `infrastructure/`, `composition/`, `.server.` files, or any other module (including sibling `modules/*/presentation/`) from `presentation/`.
- Import `modules/*/tests/` from any production source file.
- Read or write another module's Firestore collections directly.
- Re-export another module's private model or forward external contracts through `*.ports.ts`, `*.dtos.ts`, or `*.events.ts`.
- Create duplicate repository interfaces for the same operation.

## Verification

- `pnpm check:architecture`
- `pnpm test` and `pnpm firebase:exec 'pnpm test:integration'`
