# Tests: Integration (`tests/integration`)

## Role

Firebase Emulator integration suites (`*.test.ts`, `*.test.tsx`) verifying real Firestore transactions, Auth verification, rehydration, and cross-context persistence against `demo-web-app`.

## Rules

- Use JDK 25 LTS for all Firebase Emulator integration runs; verify the Java major version before execution.
- Run exclusively via `pnpm firebase:exec 'pnpm test:integration'` (Auth `19099`, Firestore `18080`, Storage `19199`).
- Assert emulator identity (`demo-web-app` + emulator host env vars) before executing any writes.
- Clean up created documents and users in `afterEach`/`afterAll` even when a test fails.

## Must Not

- Run integration tests against real staging or production Firebase projects.
- Leave orphaned state that causes order-dependent test failures.

## Verification

- `pnpm firebase:exec 'pnpm test:integration'`
