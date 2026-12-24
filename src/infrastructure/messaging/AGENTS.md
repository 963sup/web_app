# Infrastructure: Messaging (`src/infrastructure/messaging`)

## Role

Server-only queue transport, delivery acknowledgements, and retry mechanics (`@upstash/qstash`).

## Rules

- Use `*.server.ts` filenames only (`serverOnly: true`, `uses: ['http']`).
- Keep business idempotency, replay receipts, and state transitions in the consuming context.
- Inject delivery functions and configuration through explicit ports at trusted composition boundaries.

## Must Not

- Add `*.client.ts` files or embed domain policies inside queue transport helpers.
- Import unregistered infrastructure areas.

## Verification

- `pnpm check:architecture` and `pnpm test`
