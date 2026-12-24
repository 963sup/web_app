# Interfaces: Components (`src/interfaces/components`)

## Role

Reusable cross-feature presentation components built from props, callbacks, and `components/ui/` primitives.

## Rules

- Build stateless or purely presentational components driven by explicit props and callbacks.
- Compose primitives from `src/interfaces/components/ui/`.
- Promote a component here only after verified reuse across multiple features.

## Must Not

- Import from `src/interfaces/features/`, `src/interfaces/routes/`, `src/platform/`, or any `*.server.ts` module.
- Perform feature data fetching or route navigation directly inside shared presentation components.

## Verification

- `pnpm check:architecture`
- `pnpm test:e2e`
