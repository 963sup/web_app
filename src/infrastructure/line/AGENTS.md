# Infrastructure: LINE (`src/infrastructure/line`)

## Role

LINE Login/Bot server verification (`identity.server.ts`) and browser LIFF bridge (`liff.client.ts`).

## Rules

- Keep `@line/liff` strictly in `*.client.ts` and load it only at LINE entry points.
- Keep `@line/bot-sdk`, channel secrets, webhook signature verification, and token exchange strictly in `*.server.ts`.
- Allowed peer infrastructure dependency: `http` only.
- Map verified external identities into domain models inside the owning module or `src/interfaces/app/server/` boundary.

## Must Not

- Import `@line/bot-sdk` from `*.client.ts` or `@line/liff` from `*.server.ts`.
- Import `telegram/` or other unregistered infrastructure areas.

## Verification

- `tests/unit/providers.test.ts`
- Run `pnpm test` and `pnpm check:architecture`
