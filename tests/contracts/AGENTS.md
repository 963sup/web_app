# Context: Tests — Contracts (`tests/contracts`)

## Purpose
Consumer-visible contract tests (`*.test.ts`, `*.test.tsx`) plus Node-run architecture governance suites (`architecture.test.mjs`, `matrix.test.mjs`).

## Owns
- Independent layer-matrix expectations and architecture policy acceptance/rejection fixtures.

## Decides
- Representative source/target pairs for each architectural layer in `matrix.test.mjs`.

## Consumes
- `architecture.config.mjs`, `.dependency-cruiser.mjs`, and the real `depcruise` CLI.

## Invariants
- Keep `architecture.test.mjs` and `matrix.test.mjs` runnable under `node --test` (excluded from Vitest in `package.json`).
- Keep `matrix.test.mjs` positive/negative expectations independent of the rule compiler itself.
- Add representative source/target pairs whenever introducing a new layer.

## Rejected Transitions
- Deriving matrix test expectations from the rule compiler under test.
- Mutating repository files directly during governance test runs.

## Failure Semantics
- Exercise both pass and fail exit statuses plus `ARCHITECTURE.md` drift detection in isolated temp directories.

## Verification
- `pnpm check:architecture`
- `pnpm test`
