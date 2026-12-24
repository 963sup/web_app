# Interfaces: UI Primitives (`src/interfaces/components/ui`)

## Role

Portable shadcn/ui design-system primitives and their local utility helper (`utils.ts`).

## Rules

- Use `components.json` aliases and keep primitives self-contained and portable.
- Keep shadcn utility helpers exclusively in `components/ui/utils.ts`.
- Verify keyboard navigation, ARIA semantics, and focus management for interactive controls.

## Must Not

- Import from `src/interfaces/components/` (parent), `features/`, `hooks/`, `routes/`, `platform/`, or server code (`ui-isolation` and `presentation-only` rules).

## Verification

- `pnpm check:architecture`
- `pnpm test:e2e`
