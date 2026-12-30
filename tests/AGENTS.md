# Context: Tests (`tests`)

## Purpose
Five isolated verification suites aligned with `architecture.config.mjs`: `unit/` (Vitest), `contracts/` (Vitest + Node governance checks), `oracles/` (Vitest), `integration/` (Firebase Emulator), and `e2e/` (Playwright).

## Owns
- Suite isolation, naming (`<slug>.test.ts(x)` or `<slug>.spec.ts`), and capability grouping rules across `tests/`.

## Decides
- Suite assignment by verified behavior: deterministic decisions (`unit`), consumer/boundary contracts (`contracts`), independent invariants/counterexamples (`oracles`), Firestore/Auth emulator persistence (`integration`), public browser journeys (`e2e`).

## Consumes
- Production public entry points of the area under test and `demo-web-app` demo fixtures only.

## Invariants
- Group related cases at most one level deep by capability (`tests/<suite>/<capability>/<slug>.test.ts`).
- Pair every rejected governance case with a legal positive control.
- Run governance fixtures in isolated temporary directories and always clean them up.

## Rejected Transitions
- Importing one test suite from another (e.g. `e2e/` importing `integration/`).
- Placing emulator setup or direct Firestore persistence assertions inside `tests/e2e/`.
- Relaxing architecture or domain rules to turn a failing fixture green.

## Failure Semantics
- Temp directories and test state must clean up even when assertions throw.
- Test failures report exact suite boundary violations without mutating repository files.

## Verification
- `pnpm test` (`unit`, `contracts`, `oracles`)
- `pnpm check:architecture` (`tests/contracts/architecture.test.mjs`, `tests/contracts/matrix.test.mjs`)
- `pnpm firebase:exec 'pnpm test:integration'`
- `pnpm test:e2e`
