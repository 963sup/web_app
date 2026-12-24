# Tests: Oracles (`tests/oracles`)

## Role

Property-based and invariant oracle suites (`*.test.ts`) verifying domain laws and reproducible counterexamples across contexts (using Vitest and `fast-check`).

## Rules

- Name files `<slug>.test.ts` or `<capability>/<slug>.test.ts`.
- Derive expected outcomes independently from the business invariant — never by calling the implementation under test as its own oracle.
- Test boundary thresholds plus both adjacent values, and record reproducible seeds for counterexamples.

## Must Not

- Mirror implementation bugs by asserting against helper logic copied from the subject under test.
- Depend on live network or external services.

## Verification

- `pnpm test`
