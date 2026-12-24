# Interfaces: Hooks (`src/interfaces/hooks`)

## Role

Reusable cross-route React interaction hooks named `use-<slug>.ts`.

## Rules

- Use `use-<slug>.ts` filenames exclusively.
- Keep module-specific hooks in `src/modules/<module>/presentation/<module>-<name>.hooks.ts` and let TanStack Query own remote data.
- Clean up every subscription, listener, and timer on unmount.

## Must Not

- Import from `src/modules/`, `src/interfaces/routes/`, `src/platform/`, `src/composition/`, or server modules.

## Verification

- `pnpm check:architecture`
- `pnpm test`
