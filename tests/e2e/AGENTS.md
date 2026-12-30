# Context: Tests — End-to-End (`tests/e2e`)

## Purpose
Playwright browser suites (`*.spec.ts`) verifying user-visible journeys across public routes and rendered UI surfaces.

## Owns
- Browser journey assertions matching `playwright.config.ts` (`testDir: 'tests/e2e'`).

## Decides
- End-to-end user-flow coverage through public navigation and interactive controls.

## Consumes
- Public application routes, rendered DOM, and Playwright Chromium (`pnpm exec playwright install --with-deps chromium`).

## Invariants
- Name files `<slug>.spec.ts` or `<capability>/<slug>.spec.ts`.
- Assert exclusively user-visible behavior and DOM state.

## Rejected Transitions
- Importing internal server wiring or asserting directly against internal persistence stores.
- Running or writing against production environments.

## Failure Semantics
- Missing browser binaries or broken public user journeys fail `pnpm test:e2e` without masking backend errors.

## Verification
- `pnpm test:e2e`
