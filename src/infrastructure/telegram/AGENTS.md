# Context: Infrastructure — Telegram (`src/infrastructure/telegram`)

## Purpose
Telegram Mini App browser bridge (`mini-app.client.ts`) and server-side `initData`/webhook verification (`identity.server.ts`).

## Owns
- Telegram SDK encapsulation (`grammy`/`@grammyjs`), bot token handling, `initData` HMAC validation, and webhook `secret_token` verification.

## Decides
- Cryptographic authenticity of incoming Telegram webhooks and Mini App `initData`.

## Consumes
- Peer infrastructure: `http` only.

## Invariants
- Keep Mini App browser bridge strictly in `*.client.ts`.
- Keep `grammy`/`@grammyjs`, bot tokens, HMAC validation, and `secret_token` checks strictly in `*.server.ts`.
- Test independently of `line/`.

## Rejected Transitions
- Importing `grammy`/`@grammyjs` from `*.client.ts` or exposing bot tokens to browser code.
- Importing `line/` or other unregistered infrastructure areas.

## Failure Semantics
- Invalid `initData` HMAC signatures or mismatched webhook `secret_token` values reject fail-closed before dispatching.

## Verification
- `tests/unit/providers.test.ts`, `tests/unit/bot.test.ts`
- `pnpm test` and `pnpm check:architecture`
