# Shared: Kernel (`src/shared/kernel`)

## Role

Stable cross-context domain concepts agreed upon by `>= 2` independent business owners (currently `repository-id.ts`).

## Rules

- Add a concept only when independent context owners agree on both meaning and change policy.
- Document owning/consuming contexts and cover the invariant with deterministic tests.
- Depend only on `src/shared/kernel` and `src/shared/primitives`.

## Must Not

- Import from `contexts/`, `platform/`, `infrastructure/`, `composition/`, `interfaces/`, or external packages.
- Hide context-specific policies inside kernel types.

## Verification

- `pnpm check:architecture`
- `pnpm test` (`tests/oracles/domain-values.test.ts`)
