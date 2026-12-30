# Context: Interfaces — Styles (`src/interfaces/styles`)

## Purpose
Global design tokens, theme variables, and Tailwind CSS entry stylesheets (`globals.css`).

## Owns
- Application-wide CSS entry points and design tokens (`kebab-case` `*.css`).

## Decides
- Global theme tokens and Tailwind v4 entry imports.

## Consumes
- Tailwind CSS and design token packages imported inside `globals.css`.

## Invariants
- Use `kebab-case` `*.css` filenames only.
- Keep feature-specific styling local to the feature.
- Verify root stylesheet imports before moving or renaming globals.

## Rejected Transitions
- Placing TypeScript/JavaScript modules or feature-specific overrides inside `styles/`.

## Failure Semantics
- Broken stylesheet imports or invalid filenames fail `pnpm build` or `pnpm check:architecture`.

## Verification
- `pnpm build` and `pnpm check:architecture`
