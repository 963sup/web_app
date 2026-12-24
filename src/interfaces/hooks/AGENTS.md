# Interfaces: Hooks (`src/interfaces/hooks`)

## Role

Reusable cross-feature React interaction hooks named `use-<slug>.ts`.

## Rules

- Use `use-<slug>.ts` filenames exclusively.
- Keep feature-specific state local to `features/<capability>/hooks/use-*.ts` and let TanStack Query own remote data.
- Clean up every subscription, listener, and timer on unmount.

## Must Not

- Import from `src/interfaces/features/`, `src/interfaces/routes/`, `src/platform/`, or server modules.

## Verification

- `pnpm check:architecture`
- `pnpm test`
