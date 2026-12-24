# Interfaces: Styles (`src/interfaces/app/styles`)

## Role

Global design tokens, theme variables, and Tailwind CSS entry stylesheets (`globals.css`).

## Rules

- Use `kebab-case` `*.css` filenames only.
- Keep global tokens, theme definitions, and Tailwind entry imports here; keep feature-specific styling local to the feature.
- Verify `components.json` and root stylesheet imports before moving or renaming globals.

## Must Not

- Place TypeScript/JavaScript modules or feature-specific overrides here.

## Verification

- `pnpm build` and `pnpm check:architecture`
