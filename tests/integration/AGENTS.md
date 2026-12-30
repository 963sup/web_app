# Context: Tests — Integration (`tests/integration`)

## Purpose
Firebase Emulator integration suites verifying real Firestore transactions, Auth verification, rehydration, and cross-context persistence against `demo-web-app`.

## Owns
- Emulator lifecycle guardrails and persistence cleanup contracts for integration tests.

## Decides
- Transactional persistence assertions across Firestore, Auth (`19099`), and Storage (`19199`) emulators.

## Consumes
- `pnpm firebase:exec` wrapper (JDK 25 LTS) and local emulator host env vars (`Firestore 18080`, `Auth 19099`, `Storage 19199`).

## Invariants
- Assert emulator identity (`demo-web-app` + emulator host env vars) before executing any write.
- Verify Java major version `25` before execution.
- Clean up created documents and users in `afterEach`/`afterAll`.

## Rejected Transitions
- Running integration tests outside `pnpm firebase:exec` or against real staging/production Firebase projects.
- Leaving orphaned emulator state that creates order-dependent tests.

## Failure Semantics
- Cleanup hooks must execute even when a test fails mid-transaction.
- Missing emulator host guards abort before issuing any write.

## Verification
- `pnpm firebase:exec 'pnpm test:integration'`
