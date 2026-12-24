# Infrastructure: Telegram (`src/infrastructure/telegram`)

## Role

Telegram Mini App browser bridge (`mini-app.client.ts`) and server-side `initData`/webhook verification (`identity.server.ts`).

## Rules

- Keep Mini App browser bridge initialization strictly in `*.client.ts`.
- Keep `grammy`/`@grammyjs`, bot tokens, `initData` HMAC validation, and webhook `secret_token` checks strictly in `*.server.ts`.
- Allowed peer infrastructure dependency: `http` only; test independently of `line/`.

## Must Not

- Import `grammy`/`@grammyjs` from `*.client.ts` or expose bot tokens to browser code.
- Import `line/` or other unregistered infrastructure areas.

## Verification

- `tests/unit/providers.test.ts`, `tests/unit/bot.test.ts`
- Run `pnpm test` and `pnpm check:architecture`
