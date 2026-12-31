# Context: Interfaces — shadcn (`src/interfaces/shadcn`)

## Purpose
Sole shared UI primitive library (`pnpm exec shadcn add <component>`), including untrusted markdown/code rendering (`markdown.tsx`).

## Owns
- Business-neutral, client-safe, flat UI primitive components.

## Decides
- Accessible control implementations permitted to render native `<button>`, `<input>`, `<select>`, `<textarea>`, `<dialog>` elements (`shadcnControlRule` in `architecture.config.mjs`).

## Consumes
- Allowed UI dependencies listed in `architecture.config.mjs` (`external.shadcn`).

## Invariants
- Stay business-neutral, client-safe, and flat.
- `markdown.tsx` renders with `allowHtml={false}` and URL-scheme guarding.

## Rejected Transitions
- Importing business modules, routes, or server code.
- Composing business views inside `shadcn/`.

## Failure Semantics
- Native controls placed outside `src/interfaces/shadcn/` fail `shadcnControlRule` in `scripts/check-structure.mjs` (scanning `src/interfaces/routes` and `src/modules`).

## Verification
- `pnpm check:architecture`
