# Context: Interfaces — Web (`src/interfaces/web`)

## Purpose
Web HTTP/browser transport wrappers and registered server-side use-case composition files (`provider`, `identity`, `session`, `governance`, `operations`, `workspace`, `activity`, `notifications` `.server.ts`).

## Owns
- `provider.server.ts` — verified provider selection.
- Registered Web server composition entry points (`serverScopes` in `architecture.config.mjs`).
- Pure client transport wrappers (`identity-login.ts`, `workspace-api.ts`).

## Decides
- Explicit server-side composition of Web use cases within `serverScopes`.

## Consumes
- Strictly the paths granted per file in `architecture.config.mjs` `serverScopes`.

## Invariants
- Keep transaction helpers private and business decisions inside owning modules.
- Keep `identity-login.ts` and `workspace-api.ts` as pure transport wrappers; caching and invalidation live in TanStack Query.
- Isolate browser code from server implementations.

## Rejected Transitions
- Adding unregistered cross-module imports outside `serverScopes` or caching remote state inside transport wrappers.

## Failure Semantics
- Server composition entry points fail closed on unauthenticated sessions or denied authorization decisions without exposing raw SDK errors to browsers.

## Verification
- `pnpm check`, `pnpm firebase:exec 'pnpm test:integration'`, and `pnpm test:e2e`
