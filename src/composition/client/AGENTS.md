# Client Composition (`src/composition/client`)

## Role

Browser-side composition modules (`*.client.ts`) that wire public client capabilities (e.g., Firebase Web Auth, LIFF, Telegram Mini App bridges) on demand.

## Rules

- Use `*.client.ts` filenames only.
- Pass public `VITE_*` configuration only and initialize platform SDK clients lazily on user/entry demand.
- Delegate all authoritative decisions and state transitions to server composition endpoints.

## Must Not

- Import `*.server.ts`, `composition/server/*`, server-only infrastructure, or Admin SDKs (directly or transitively).
- Embed secrets or perform authoritative authorization decisions on the client.

## Verification

- `pnpm check:architecture`
- `pnpm test:e2e`
