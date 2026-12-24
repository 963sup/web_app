# Interfaces: App (`src/interfaces/app`)

## Role

Application-wide entry points, provider setup, server entry handlers (`entry.server.ts`, `identity.server.ts`), and client bootstrap (`bootstrap.client.ts`).

## Rules

- Defer platform SDK startup until needed; wire browser composition via `bootstrap.client.ts` and expose narrow capabilities to views.
- Keep generated localization in `app/i18n/generated/` and global styling in `app/styles/`.
- Assemble module `presentation/` views in `src/interfaces/routes/` and pass data/callbacks via props.

## Must Not

- Import `src/modules/` or `src/interfaces/routes/` directly from `app/` (`routes-only-modules`, `routes-only-presentation-reach`, `route-direction`).
- Import internal `composition/server/request.server.ts` or `root.server.ts` directly.

## Verification

- `pnpm check:architecture`
- `pnpm test:e2e`
