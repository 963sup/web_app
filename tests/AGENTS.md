# Verification & Tests (`tests`)

## Role

Five isolated test suites matching `architecture.config.mjs`: `unit/` (Vitest), `contracts/` (Vitest + Node architecture checks), `oracles/` (Vitest), `integration/` (Firebase Emulator), and `e2e/` (Playwright).

## Rules

- Select the suite by behavior verified: `unit` for deterministic decisions, `contracts` for consumer/boundary contracts, `oracles` for independent invariants & counterexamples, `integration` for Firestore/Auth emulator persistence, `e2e` for public browser journeys.
- Group related cases at most one level deep by capability (`tests/<suite>/<capability>/<slug>.test.ts`).
- Run governance fixtures in isolated temporary directories and always clean them up; pair every rejected case with a legal positive control.
- Use demo data only (`demo-web-app`).

## Must Not

- Import one test suite from another (e.g. `e2e/` importing `integration/`).
- Relax an architecture or domain rule to make a failing fixture pass.
- Put emulator setup or direct Firestore persistence assertions inside `tests/e2e/`.

## Verification

- `pnpm test` (`unit`, `contracts`, `oracles`)
- `pnpm check:architecture` (`tests/contracts/architecture.test.mjs`, `tests/contracts/matrix.test.mjs`)
- `pnpm firebase:exec 'pnpm test:integration'`
- `pnpm test:e2e`
