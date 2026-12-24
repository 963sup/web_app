# Tests: Unit (`tests/unit`)

## Role

Fast, deterministic Vitest unit tests (`*.test.ts`, `*.test.tsx`) verifying isolated logic, platform boundaries, provider parsers, and message catalogs without network access.

## Rules

- Name files `<slug>.test.ts` or `<capability>/<slug>.test.ts` (`*.tsx` when rendering React).
- Exercise both valid decisions and rejected transitions with explicit deterministic inputs (e.g. fixed epoch milliseconds).
- Keep all tests completely offline with zero network or emulator dependencies.

## Must Not

- Call live network APIs, depend on wall-clock `Date.now()` flakiness, or import from other test suites.

## Verification

- `pnpm test`
