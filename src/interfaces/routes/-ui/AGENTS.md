# Interfaces: UI Primitives (`src/interfaces/routes/-ui`)

## Role

Portable shadcn/ui design-system primitives and their local utility helper (`utils.ts`).

## Rules

- Use `components.json` aliases and keep primitives self-contained and portable.
- Keep shadcn utility helpers exclusively in `routes/-ui/utils.ts`.
- Verify keyboard navigation, ARIA semantics, and focus management for interactive controls.

## Must Not

- Import from route helpers, route definitions, `modules/`, `platform/`, or server code (`ui-isolation` and `presentation-only` rules).

## Verification

- `pnpm check:architecture`
- `pnpm test:e2e`
