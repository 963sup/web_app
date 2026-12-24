# Source Layout (`src`)

## Role

Top-level application source organized into five enforced architectural areas (`modules`, `platform`, `interfaces`, `infrastructure`, `shared`).

## Rules

- Consult `architecture.config.mjs` and `ARCHITECTURE.md` before creating or moving any file; place code in the narrowest owning layer.
- Use `kebab-case` filenames matching the target layer's role suffix in `architecture.config.mjs`.
- Keep all module dependencies statically visible; for runtime selection, map known keys to literal dynamic import loaders (e.g. `{ details: () => import('./details') }`).
- Use `platform/` only for provider-neutral execution mechanisms; consume cross-area platform data strictly via `import type` on `*.contract.ts`.
- Keep trusted server wiring internal; use registered channel entry points and keep business decisions with their owning module.

## Must Not

- Edit generated files (`src/routeTree.gen.ts`, `src/interfaces/i18n/generated/*`).
- Hide application code in `tooling/`, generated output, or generic helper folders (`utils`, `helpers`, `common`, `misc`).
- Construct dynamic module specifiers from runtime values, call `require`, or use `import.meta.glob`.

## Verification

- Run `pnpm check:architecture` after adding, moving, or rewiring files.
