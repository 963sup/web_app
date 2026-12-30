# Context: Platform — Session (`src/platform/session`)

## Purpose
Server-side session resolution (`principal.server.ts`, `session.server.ts`, `store.port.ts`) mapping a verified session snapshot to the current internal principal.

## Owns
- `sessions` validity-window contract and `VerifiedSession` → internal principal resolution.

## Decides
- Whether a session snapshot is active at a given explicit epoch millisecond.

## Consumes
- `request/*.contract.ts` only.

## Invariants
- Enforce half-open validity windows `[issuedAt, expiresAt)` in explicit epoch milliseconds.
- Account lifecycle rules and external provider verification belong in `src/modules/identity` and `src/infrastructure/`, never here.

## Rejected Transitions
- Trusting unverified client payloads as `VerifiedSession`.
- Invoking authorization callbacks before rejecting an invalid session.

## Failure Semantics
- Malformed, expired (`now >= expiresAt`), not-yet-active (`now < issuedAt`), missing, and revoked sessions reject fail-closed.
- Unit tests verify exact lower and upper boundary timestamps.

## Verification
- `tests/unit/platform.test.ts`
- `pnpm test` and `pnpm check:architecture`
