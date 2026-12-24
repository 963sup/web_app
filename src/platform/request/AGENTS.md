# Platform: Request (`src/platform/request`)

## Role

Minimal, immutable per-request identity contract (`context.contract.ts`) constructed and frozen by trusted server wiring (`src/interfaces/app/server/`).

## Rules

- Keep `RequestContext` minimal (non-blank `requestId` and minimal internal principal).
- Create and freeze a fresh `RequestContext` per request inside trusted `src/interfaces/app/server/request.server.ts`.
- Reject blank request IDs immediately.

## Must Not

- Put credentials, provider payloads, tenant guesses, or business roles into `context.contract.ts`.
- Import peer platform capabilities (`platform.request` allows no peer imports).

## Verification

- `tests/unit/platform.test.ts`
- Run `pnpm test` and `pnpm check:architecture`
