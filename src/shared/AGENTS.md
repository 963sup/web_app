# Shared (`src/shared`)

## Role

Pure, provider-independent values (`primitives/`) and agreed cross-context domain concepts (`kernel/`).

## Rules

- Extract a file into `src/shared/` only when `>= 2` independent direct consumers share identical semantics and reasons to change (multiple files in the same context or same technical area count as 1 consumer).
- Keep business policies with their owning context; move any single-owner abstraction back to its owner.
- Ensure every dependency stays strictly inside `src/shared/`.

## Must Not

- Import from `contexts/`, `platform/`, `infrastructure/`, `composition/`, `interfaces/`, or external packages.
- Rely on shared-to-shared imports to satisfy the two-consumer rule.

## Verification

- `pnpm check:architecture` (enforces two-consumer rule via `validateUsage`)
- `pnpm test`
