# Infrastructure: Firebase (`src/infrastructure/firebase`)

## Role

Firebase Admin and Web SDK connections plus platform port implementations (`admin.server.ts`, `auth.client.ts`, `session.server.ts`, `sequence.server.ts`, `bot.server.ts`).

## Rules

- Use `runtime.server.ts` for lazy runtime lifecycle and `admin.server.ts` for named Admin App initialization, WIF/ADC credentials, and `demo-web-app` emulator wiring.
- Keep browser Firebase Web SDK imports strictly inside `*.client.ts` (e.g. `auth.client.ts`).
- Implement platform ports (`session/store.port.ts`, `execution/sequence.port.ts`, `execution/bot.port.ts`) via `import type` only.
- Keep business collection names, domain converters, and authorization inside the owning context's `adapters/*.outbound.ts`.

## Must Not

- Create `admin.client.ts` or import `firebase-admin`, `@vercel/oidc`, or `google-auth-library` in any `*.client.ts` file.
- Import other infrastructure areas except registered `config` and `observability` for runtime initialization.

## Verification

- `tests/integration/firebase.test.ts`
- Run `pnpm firebase:exec 'pnpm test:integration'` and `pnpm check:architecture`
