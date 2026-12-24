# Business Modules (`src/modules`)

## Role

Bounded business modules that own authoritative facts (`owns`), policy decisions (`decides`), aggregates, use cases, public contracts, adapters, client presentation, single-module DI/config, and module-scoped tests.

## Rules

- Draft contexts registered in `draftContexts` contain only `AGENTS.md` and `SPEC.md`. Record agreed decisions before activating implementation.

- Register `purpose`, `owns`, `decides`, and `consumes` in `architecture.config.mjs` before adding a module's first use case.
- Keep `domain/`, `ports/`, `application/`, `adapters/`, `presentation/`, `infrastructure/`, and `tests/` flat (no subdirectories), with every file prefixed by `<module>-`:
  - `domain/<module>-<name>.{aggregates|entities|value-objects|policies|specifications|services|factories|repositories|events|exceptions}.ts`
  - `ports/<module>-<name>.ports.ts`
  - `application/<module>-<name>.{commands|queries|sagas|event-handlers|dtos|mappers|services|validators}.ts`
  - `adapters/<module>-<name>.{inbound|outbound}.ts`
  - `presentation/<module>-<name>.{components.tsx|hooks.ts|query-options.ts|schemas.ts}`
  - `infrastructure/<module>-<name>.{config|di|migrations}.ts`
  - `tests/<module>-<name>.{unit|integration|contract}.test.ts`
- Register each decision slug once in `decides`; its `application/<module>-<slug>.commands.ts` and `domain/<module>-<slug>.policies.ts` may each exist at most once.
- Declare every cross-module dependency in `consumes` using `ports/*.ports` or `domain/*.events` only (never `*.dtos` or any other foreign module file), and translate foreign types at the consumer boundary.
- Keep `domain/`, `ports/`, and `application/*.dtos.ts` pure; `application/` orchestrates ports and rechecks mutable authorization/freshness facts inside write transactions; `adapters/*.inbound.ts` owns single-module workspace/governance/delivery dispatch via registered `ports/*.ports.ts`; `adapters/*.outbound.ts` owns persistence mapping and snapshot validation; `presentation/` owns all single-module UI views, components, hooks, query options, and schemas and stays client-safe; `infrastructure/*.di.ts` wires single-module dependencies for trusted server entry boundaries.
- Every activated module must include `AGENTS.md` with sections: `Registry`, `Data Ownership`, `Vocabulary & Invariants`, `Rejected Transitions`, and `Verification`.
- Instantiate only layers required by the vertical slice; test each rejected transition and boundary threshold against independent expected outcomes.

- Keep single-module business orchestration in the owning module application or inbound adapter; retain only cross-module composition and transaction wiring at a narrow trusted composition boundary; move transport-specific concerns to the owning channel. Do not create a replacement global service locator. Routes compose module views and invoke narrow operations, not business rules.

- MUST compose UI using shadcn primitives from `@/interfaces/shadcn/`; keep business-specific views local. Native semantic layout elements remain allowed.

## Must Not

- Import `platform/` from `domain/`, `ports/`, or `application/*.dtos.ts` (only `application/` use cases, `adapters/`, `presentation/`, and `infrastructure/` may `import type` from `platform/*/*.contract.ts`).
- Import `domain/`, `ports/`, `application/` (except same-module `*.dtos.ts`), `adapters/`, `infrastructure/`, `.server.` files, or any other module (including sibling `modules/*/presentation/`) from `presentation/`.
- Import `modules/*/tests/` from any production source file.
- Read or write another module's Firestore collections directly.
- Re-export another module's private model or forward external contracts through `*.ports.ts`, `*.dtos.ts`, or `*.events.ts`.
- Create duplicate repository interfaces for the same operation.

## Verification

- `pnpm check:architecture`
- `pnpm test` and `pnpm firebase:exec 'pnpm test:integration'`

- Presentation MUST prefer context-derived values, then authorized entity selection, then safe defaults, and only then free text. Use task-specific actions instead of generic API operation selectors; do not invent entity IDs or permissions. Keep business rules server-authoritative.
