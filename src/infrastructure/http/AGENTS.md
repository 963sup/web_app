# Infrastructure: HTTP (`src/infrastructure/http`)

## Role

Shared transport primitives for request timeouts, cancellation, safe retries, and error normalization.

## Rules

- Use explicit `*.server.ts` or `*.client.ts` suffixes (`uses: []`).
- Retry only operations proven idempotent and safe to repeat.
- Redact sensitive headers and tokens before normalizing or surfacing transport errors.

## Must Not

- Store provider credentials here (keep credentials in the owning provider module).
- Import other infrastructure areas or business contexts.

## Verification

- `pnpm test` and `pnpm check:architecture`
