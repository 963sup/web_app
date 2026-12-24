# Shared: Primitives (`src/shared/primitives`)

## Role

Pure, business-agnostic technical values and validation helpers (`handle.ts`, `snapshot.ts`, `values.ts`) reused by `>= 2` independent consumers.

## Rules

- Keep every primitive pure, deterministic, and independent of business vocabulary.
- Depend only on other files in `src/shared/primitives`.
- Validate malformed snapshots and values fail-closed (never silently coerce corrupt records into missing records).

## Must Not

- Import from `src/shared/kernel` (`primitive-isolation` rule), `contexts/`, `platform/`, `infrastructure/`, or external packages.

## Verification

- `pnpm check:architecture`
- `pnpm test` (`tests/oracles/domain-values.test.ts`)
