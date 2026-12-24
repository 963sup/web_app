# Tooling: Oracle Lint (`tooling/oracle-lint`)

## Role

Isolated ESLint workspace running TanStack Oracle AST governance rules (`eslint.config.mjs`) against `src/` and `tests/`.

## Rules

- Keep the ESLint-parser-compatible TypeScript 6 version isolated in this workspace (the main application uses TypeScript 7).
- Always invoke from the repository root via `pnpm check:oracles` (included in `pnpm check:architecture` and `pnpm check`).

## Must Not

- Weaken, disable, or add exemptions to Oracle rules (`getServices` binding checks, server wiring exports, dynamic imports) to accommodate non-compliant application imports.

## Verification

- `pnpm check:oracles`
- `pnpm check:architecture`

## Server wiring migration

Retarget server wiring export and service binding checks to registered replacement boundaries before removing legacy coverage. Add positive and negative fixtures; do not weaken the existing rules during migration.
