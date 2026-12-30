# Context: Shared (`src/shared`)

## Purpose
Pure, provider-independent values (`primitives/`) and agreed cross-context domain concepts (`kernel/`).

## Owns
- Cross-area pure values/types reused by `>= 2` independent direct consumers.

## Decides
- Promotion criteria: identical semantics and identical reasons to change across distinct consumers (multiple files in the same module or technical area count as 1 consumer).

## Consumes
- None (dependencies stay strictly inside `src/shared/`).

## Invariants
- Zero imports from `modules/`, `platform/`, `infrastructure/`, `interfaces/`, or external packages.
- Single-owner abstractions belong back in their owning context.

## Rejected Transitions
- Relying on shared-to-shared imports to satisfy the two-consumer rule.
- Placing business policies inside `src/shared/`.

## Failure Semantics
- `validateUsage` in `architecture.config.mjs` fails `pnpm check:architecture` whenever a file has fewer than 2 independent direct consumers.

## Verification
- `pnpm check:architecture`
- `pnpm test`
