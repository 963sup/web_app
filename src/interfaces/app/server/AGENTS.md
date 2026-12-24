# Interfaces: App Server Wiring (`src/interfaces/app/server`)

## Role

Server-side runtime wiring (`*.server.ts`) inside `interfaces/app/` that binds HTTP handlers and webhooks to narrow module use cases and inbound adapters inside explicit Firestore transactions.

## Rules

- Use `*.server.ts` filenames only; keep `root.server.ts` and `request.server.ts` internal to `interfaces/app/server/`.
- Export only named operation functions (`export async function ...`); never forward raw `getServices()` or SDK clients.
- Use explicit static named imports only; invoke `getServices()` methods directly without aliasing or returning clients.
- Delegate single-module workspace/governance/delivery dispatch and view shaping to `src/modules/<module>/adapters/<module>-*.inbound.ts` using registered `ports/*.ports.ts`; keep `interfaces/app/server/` focused on transaction boundaries, cross-module aggregations, and post-commit event fan-out.
- Recheck mutable authorization and eligibility facts inside the Firestore write transaction (`withIdentity` / `withPlatform`).

- Treat this directory as a composition boundary, not a business module. Extract existing single-module use cases and dispatch into the owning module before moving transport code; keep only necessary transaction, dependency injection and cross-module orchestration here.

## Must Not

- Inline single-module domain mutations or query/view assembly here when it belongs in a module's `application/` or `adapters/*.inbound.ts`.
- Import `interfaces/routes/`, `interfaces/app/*.client.ts`, `modules/*/presentation/`, or client-only infrastructure (`*.client.ts`).
- Log credentials, raw tokens, PII, or raw SDK errors.

## Verification

- `pnpm check:architecture` (including Oracle ESLint `service-access` checks)
- `pnpm firebase:exec 'pnpm test:integration'`
