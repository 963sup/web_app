# Context: Infrastructure — Firebase (`src/infrastructure/firebase`)

## Purpose
Firebase Admin and Web SDK connections plus platform port implementations (`admin.server.ts`, `auth.client.ts`, `session.server.ts`, `sequence.server.ts`, `bot.server.ts`).

## Owns
- `ai-usage.server.ts` exclusively persists technical AI reservations and usage. Unknown provider cost retains the hold; terminal settlement is idempotent.
- Named Admin App lifecycle (`runtime.server.ts`, `admin.server.ts`), WIF/ADC credentials, `demo-web-app` emulator wiring, and Firebase Web SDK browser auth (`auth.client.ts`).

## Decides
- Lazy runtime initialization and Firebase-backed implementation of platform ports.

## Consumes
- Peer infrastructure: `config`, `observability`.
- `import type` contracts: `platform/session/store.port.ts`, `platform/execution/sequence.port.ts`, `platform/execution/bot.port.ts` (plus audit/outbox/rate-limit ports).

## Invariants
- Keep browser Firebase Web SDK strictly inside `*.client.ts`.
- Keep Admin SDK, `@vercel/oidc`, and `google-auth-library` strictly inside `*.server.ts`.

## Rejected Transitions
- Creating `admin.client.ts` or importing `firebase-admin`, `@vercel/oidc`, or `google-auth-library` from `*.client.ts`.
- Importing peer infrastructure areas other than `config` and `observability`.
- Placing business collection names, domain converters, or authorization logic here.

## Failure Semantics
- Runtime initialization fails closed on invalid credentials or mismatched emulator configuration; lazy initialization avoids side effects at module import time.

## Verification
- `tests/integration/firebase.test.ts`
- `pnpm firebase:exec 'pnpm test:integration'` and `pnpm check:architecture`
