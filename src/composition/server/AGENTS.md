# Server Composition (`src/composition/server`)

## Role

Server-side composition modules (`*.server.ts`) that bind request handlers and webhooks to narrow context use cases inside explicit Firestore transactions.

## Rules

- Use `*.server.ts` filenames only; keep `root.server.ts` and `request.server.ts` internal to `composition/server/`.
- Cache only process-safe provider clients; construct per-request identity, clocks, and transactions fresh on every call.
- Call `authorizeRequest` only after loading a trusted server-side session snapshot, server clock (`Date.now()`), and owner-supplied policy function.
- Delegate single-module workspace/governance/delivery dispatch and view shaping to `src/modules/<module>/adapters/<module>-*.inbound.ts` using registered `ports/*.ports.ts` (e.g. `identity/directory.ports`); keep `composition/server/` focused on transaction boundaries, cross-module aggregations, and post-commit event fan-out.
- Expose narrow, public-data-returning operations to `interfaces/` handlers.

## Must Not

- Accept a principal, session snapshot, clock, or authorization policy from client input.
- Inline single-module domain mutations or query/view assembly in `composition/server/` when it belongs in a module's `application/` or `adapters/*.inbound.ts`.
- Import `composition/client/*` or expose raw root services/SDKs outside `composition/server/`.

## Verification

- `pnpm check:architecture`
- `pnpm firebase:exec 'pnpm test:integration'`
