# Interfaces: Components (`src/interfaces/components`)

## Role

Reusable cross-route presentation components built from propscallbacksand `components/ui/` primitives.

## Rules

- Build stateless or purely presentational components driven by explicit props and callbacks.
- Compose primitives from `src/interfaces/components/ui/`.
- Promote a component here only after verified reuse across multiple routes.

## Must Not

- Import from `src/modules/`, `src/interfaces/routes/`, `src/platform/`, `src/interfaces/app/server/`, or any `*.server.ts` module.
- Perform business data fetching or domain logic inside shared presentation components.

## Verification

- `pnpm check:architecture`
- `pnpm test:e2e`
