# Context: Business Modules (`src/modules`)

## Purpose
Bounded business modules owning authoritative facts, policy decisions, aggregates, ports, use cases, adapters, client presentation, single-module DI/config, and module-scoped tests.

## Owns
- Flat layer layout inside each `<module>/` (`<module>-` filename prefix, zero subdirectories):
  - `domain/<module>-<name>.{aggregates|entities|value-objects|policies|specifications|services|factories|repositories|events|exceptions}.ts`
  - `ports/<module>-<name>.ports.ts`
  - `application/<module>-<name>.{commands|queries|sagas|event-handlers|dtos|mappers|services|validators}.ts`
  - `adapters/<module>-<name>.{inbound|outbound}.ts`
  - `presentation/<module>-<name>.{components.tsx|hooks.ts|query-options.ts|schemas.ts}`
  - `infrastructure/<module>-<name>.{config|di|migrations}.ts`
  - `tests/<module>-<name>.{unit|integration|contract}.test.ts`
- Workforce and Compensation inherit this guide and use the root product documents. Each other registered module maintains SPEC.md (observable behavior and acceptance criteria) and DESIGN.md (ownership, flow and trade-offs) at its root. Draft contexts allow only AGENTS.md, SPEC.md and DESIGN.md until activated.

## Decides
- Module boundary registration (`purpose`, `owns`, `decides`, `consumes`) in `architecture.config.mjs` before adding a module's first use case.
- Single-owner decision slug rule: each slug in `decides` maps to at most one `application/<module>-<slug>.commands.ts` and one `domain/<module>-<slug>.policies.ts`.
- Layer instantiation: create only layers needed by the vertical slice.

## Consumes
- Foreign module contracts declared in `consumes` strictly as `ports/*.ports` or `domain/*.events` (translate foreign types at the consumer boundary).
- `platform/*/*.contract.ts` via `import type` from `application/` use cases, `adapters/`, `presentation/`, and `infrastructure/` only.
- UI primitives from `@/interfaces/shadcn/`.

## Invariants
- `domain/`, `ports/`, and `application/*.dtos.ts` remain pure (zero UI, infrastructure, or `platform/` imports).
- `application/` orchestrates ports and rechecks mutable authorization/freshness facts inside write transactions.
- `adapters/*.inbound.ts` owns single-module dispatch via registered ports; `adapters/*.outbound.ts` owns persistence mapping and fail-closed snapshot validation.
- `presentation/` stays client-safe; prefers context-derived values → authorized entity selection → safe defaults → free text; uses task-specific actions (never generic API operation selectors or invented IDs/permissions).
- `infrastructure/*.di.ts` wires single-module dependencies for trusted server entry boundaries; cross-module transaction wiring stays in narrow trusted composition boundaries.
- Each local module `AGENTS.md` contains the 8 sections (`Purpose`, `Owns`, `Decides`, `Consumes`, `Invariants`, `Rejected Transitions`, `Failure Semantics`, `Verification`) and omits parent rules.

## Rejected Transitions
- Importing `platform/` from `domain/`, `ports/`, or `application/*.dtos.ts`.
- Importing `domain/`, `ports/`, `application/` (except same-module `*.dtos.ts`), `adapters/`, `infrastructure/`, `.server.` files, or sibling modules from `presentation/`.
- Importing `modules/*/tests/` from production source.
- Consuming foreign `*.dtos.ts`, reading/writing foreign Firestore collections, re-exporting foreign private models, forwarding external contracts through `*.ports.ts`/`*.dtos.ts`/`*.events.ts`, or creating duplicate repository interfaces for the same operation.
- Creating a replacement global service locator.

## Failure Semantics
- Outbound adapters validate persisted snapshots fail-closed and never coerce corrupt records into missing records.
- Test each rejected transition and boundary threshold against independent expected outcomes.

## Verification
- `pnpm check:architecture`
- `pnpm test`
- `pnpm firebase:exec 'pnpm test:integration'`
