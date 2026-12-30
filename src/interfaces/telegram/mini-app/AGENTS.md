# Context: Interfaces — Telegram Mini App (`src/interfaces/telegram/mini-app`)

## Purpose
Telegram Mini App client entry adapter (`*.client.ts`).

## Owns
- Browser-side Telegram Mini App entry wiring bridging `initData`/lifecycle into app navigation/auth.

## Decides
- Client-side Telegram Mini App initialization handoff only.

## Consumes
- Matching Telegram client adapter in `src/infrastructure/telegram/`.

## Invariants
- Delegate all SDK operations to `src/infrastructure/telegram/`.

## Rejected Transitions
- Importing server code, other channels (`line/`, `web/`), or module internals.

## Failure Semantics
- Missing or failed Mini App bootstrap surfaces explicitly without falling back to unverified identity.

## Verification
- `pnpm build` and `pnpm check:architecture`
