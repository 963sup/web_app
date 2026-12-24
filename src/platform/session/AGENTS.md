# Platform: Session (`src/platform/session`)

## Role

Server-side session resolution (`principal.server.ts`, `session.server.ts`, `store.port.ts`) translating a verified session snapshot into the current internal principal.

## Rules

- Enforce half-open validity windows `[issuedAt, expiresAt)` in explicit epoch milliseconds.
- Reject malformed, expired, not-yet-active, missing, and revoked sessions before invoking any authorization callback.
- Exercise exact lower and upper timestamp boundaries in unit tests.

## Must Not

- Place account lifecycle rules or external provider verification here (those belong in `src/contexts/identity` and `src/infrastructure/`).
- Trust unverified client payloads as `VerifiedSession`.

## Verification

- `tests/unit/platform.test.ts`
- Run `pnpm test` and `pnpm check:architecture`
