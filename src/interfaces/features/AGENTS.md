# Interfaces: Features (`src/interfaces/features`)

## Role

Capability-scoped UI screens grouped one directory deep (`features/<capability>/`), rendering server projections and submitting commands via handlers.

## Rules

- Start with a single view file in `features/<capability>/`; add private `components/` and `hooks/use-*.ts` beside it only when needed.
- Promote subcomponents or hooks to `src/interfaces/components/` or `src/interfaces/hooks/` only after verified cross-feature reuse.
- Keep sibling capabilities completely independent; compose sibling features in `src/interfaces/routes/`.
- Render available actions from server projections without re-implementing role logic.

## Must Not

- Import another sibling feature directly or transitively through any intermediary.
- Import `src/interfaces/routes/` (`route-direction` rule) or import context contracts from private `features/<capability>/hooks/*` (`feature-private-ui` rule).

## Verification

- `pnpm check:architecture`
- `pnpm test:e2e`
