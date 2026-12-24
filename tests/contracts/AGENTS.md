# Tests: Contracts (`tests/contracts`)

## Role

Consumer-visible contract tests (`*.test.ts`, `*.test.tsx`) plus Node-run architecture governance suites (`architecture.test.mjs`, `matrix.test.mjs`).

## Rules

- Keep `architecture.test.mjs` and `matrix.test.mjs` runnable under `node --test` via `pnpm check:architecture`.
- Run fixture mutations in isolated temporary directories and verify both exit statuses (pass and fail) plus `ARCHITECTURE.md` drift detection.
- In `matrix.test.mjs`, test every layer pair through the real `depcruise` CLI with independent positive/negative controls and include a representative source/target for any new layer.

## Must Not

- Derive positive/negative matrix expectations from the rule compiler itself (keep expectations independent).
- Mutate repository files directly during test runs.

## Verification

- `pnpm check:architecture`
- `pnpm test`
