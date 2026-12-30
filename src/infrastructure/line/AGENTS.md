# Context: Infrastructure — LINE (`src/infrastructure/line`)

## Purpose
LINE Login/Bot server verification (`identity.server.ts`) and browser LIFF bridge (`liff.client.ts`).

## Owns
- LINE SDK encapsulation (`@line/bot-sdk`, `@line/liff`), channel secret handling, webhook signature verification, and token exchange.

## Decides
- Cryptographic authenticity of incoming LINE webhooks and LINE identity tokens.

## Consumes
- Peer infrastructure: `http` only.

## Invariants
- Keep `@line/liff` strictly in `*.client.ts` and load lazily only at LINE entry points.
- Keep `@line/bot-sdk`, channel secrets, webhook verification, and token exchange strictly in `*.server.ts`.
- Map verified external identities into domain models inside the owning module or trusted channel boundary.

## Rejected Transitions
- Importing `@line/bot-sdk` from `*.client.ts` or `@line/liff` from `*.server.ts`.
- Importing `telegram/` or other unregistered infrastructure areas.

## Failure Semantics
- Invalid webhook signatures or unverified tokens reject fail-closed before invoking downstream handlers.

## Verification
- `tests/unit/providers.test.ts`
- `pnpm test` and `pnpm check:architecture`
