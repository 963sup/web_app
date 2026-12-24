# Tests: End-to-End (`tests/e2e`)

## Role

Playwright browser suites (`*.spec.ts`) asserting user-visible journeys through public routes and UI surfaces.

## Rules

- Name files `<slug>.spec.ts` or `<capability>/<slug>.spec.ts` matching `playwright.config.ts` (`testDir: 'tests/e2e'`).
- Assert user-visible behavior and DOM state through public routes and interactions.
- Ensure Playwright Chromium is installed (`pnpm exec playwright install --with-deps chromium`) before running.

## Must Not

- Import `src/interfaces/app/server/*` or assert directly against internal persistence stores (put those in `tests/integration/`).
- Write to production environments.

## Verification

- `pnpm test:e2e`
