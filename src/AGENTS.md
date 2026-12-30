# Context: Source Layout (`src`)

## Purpose
Top-level application source housing the five enforced architectural areas (`modules`, `platform`, `interfaces`, `infrastructure`, `shared`) and framework entry files (`src/router.tsx`, `src/routeTree.gen.ts`).

## Owns
- Cross-area `src/` placement conventions and static module-graph rules shared across all five areas.

## Decides
- Filename casing and layer role suffix compliance per `architecture.config.mjs`.

## Consumes
- `architecture.config.mjs` layer definitions and allowed import targets.

## Invariants
- Use `kebab-case` filenames matching the owning layer's role suffix.
- Keep all dependencies statically visible; for runtime selection, map known keys to literal dynamic import loaders (e.g. `{ details: () => import('./details') }`).
- Cross-area reads of `platform/` data use `import type` on `*.contract.ts` only.
- Trusted server wiring stays internal to registered channel entry points.

## Rejected Transitions
- Creating generic helper folders or filenames (`utils`, `helpers`, `common`, `misc`).
- Constructing dynamic module specifiers from runtime values, calling `require`, or using `import.meta.glob`.
- Hiding application code inside generated outputs or `tooling/`.

## Failure Semantics
- Unlisted paths, invalid role suffixes, or illegal cross-layer imports fail `pnpm check:architecture`.

## Verification
- `pnpm check:architecture` after adding, moving, or rewiring files.
