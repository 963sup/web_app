# Interfaces: App (`src/interfaces/app`)

## Role

Application-wide entry points, provider setup, server entry handlers (`entry.server.ts`, `http.server.ts`), and client bootstrap (`bootstrap.client.ts`).

## Rules

- Defer platform SDK startup until needed; wire browser SDK clients directly in `bootstrap.client.ts` and expose narrow capabilities to routes.
- Keep generated localization in `i18n/generated/`, global styling in `styles/`, and server runtime wiring in `app/server/`.
- Keep `app/` strictly to entry/transport/bootstrap helpers (`entry.server.ts`, `http.server.ts`, `bootstrap.client.ts`, `workspace-api.ts`); place single-module UI views in `src/modules/<module>/presentation/` and generic cross-route shells in `src/interfaces/routes/-*.tsx`.

## Must Not

- Place React business views or stateful feature bars inside `src/interfaces/app/`.
- Import `src/modules/` or `src/interfaces/routes/` directly from `app/` outside `app/server/` (`routes-only-modules`, `routes-only-presentation-reach`, `route-direction`).
- Import internal `app/server/request.server.ts` or `app/server/root.server.ts` directly from HTTP handlers or client code.

## Verification

- `pnpm check:architecture`
- `pnpm test:e2e`

- HTTP entry and workspace transport now belong to `interfaces/web/`; this transitional directory retains only server composition pending extraction.
