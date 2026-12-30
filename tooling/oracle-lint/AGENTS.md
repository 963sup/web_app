# Context: Oracle Lint (`tooling/oracle-lint`)

## Purpose
Isolated ESLint workspace executing TanStack Oracle AST governance rules (`eslint.config.mjs`) against `src/` and `tests/`.

## Owns
- ESLint configuration (`eslint.config.mjs`) and its ESLint-parser-compatible TypeScript 6 toolchain (isolated from root TypeScript 7).

## Decides
- AST rule enforcement for `getServices` binding checks, server wiring exports, and dynamic import restrictions.

## Consumes
- `@tanstack/oracles` and repository `src/` and `tests/` ASTs (invoked from root via `pnpm check:oracles`).

## Invariants
- Always invoke from repository root via `pnpm check:oracles` (runs inside `pnpm check:architecture` and `pnpm check`).
- Keep TypeScript 6 isolated inside this workspace.

## Rejected Transitions
- Weakening, disabling, or adding exemptions to Oracle rules to accommodate non-compliant application imports.
- Removing legacy server-wiring checks before retargeting export and `getServices` binding rules to registered replacement boundaries with positive and negative fixtures.

## Failure Semantics
- Any Oracle AST violation exits non-zero and blocks `pnpm check:architecture`.

## Verification
- `pnpm check:oracles`
- `pnpm check:architecture`
