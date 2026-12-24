# GEMINI.md — Refactoring & Verification Toolchain

High-leverage tools verified during architectural refactoring in this repository. Follow `AGENTS.md` and `architecture.config.mjs` as the primary sources of truth.

## Recommended Tools

| Tool | Command | Primary Value | Concrete Failure Modes Caught |
| --- | --- | --- | --- |
| `dependency-cruiser` + Structure Gate | `npm run check:dependencies` / `npm run architecture:sync` | Enforces file path whitelist, five-area layer grants, cross-module `ports/*.ports.ts` + `domain/*.events.ts` isolation, transitive reachability, and `ARCHITECTURE.md` sync | Caught `ui-contract` blocking server wiring event fan-out; caught `i18n/generated/` drift after Vite build |
| Architecture & Matrix Contract Suite | `node --test tests/contracts/architecture.test.mjs tests/contracts/matrix.test.mjs` | Exhaustively tests all 676 layer-pair × import-form (`direct`, `type`, `lazy`, `relay`) edges, mutation checks, and isolated fixture graphs | Verified transitive isolation survives single-rule removal and proved retired paths (`src/composition/**`, `application/*.ports.ts`) fail closed |
| TypeScript 7 Native Compiler (`tsgo` / `tsc`) | `npx tsc --noEmit` | Fast whole-project type verification after cross-module moves and port extraction | Caught return-type mismatch (`ProofResult` vs `string`) on client bootstrap wiring |
| `oxlint` (`tsgolint` type-aware) | `npm run lint:prepared` | Type-aware linting (`--type-aware --deny-warnings`) across `src/` and `tests/` in ~4s, including provider import restrictions | Caught type-aware lint violations and disallowed direct provider SDK imports |
| Oracle ESLint (`@tanstack/eslint-plugin-oracles`) | `./tooling/oracle-lint/node_modules/.bin/eslint --config tooling/oracle-lint/eslint.config.mjs src tests` | Tracks `getServices()` bindings/aliases, enforces named `FunctionDeclaration` exports in registered trusted server entry points, single `can<Decision>` policy ownership, and literal dynamic imports | Caught `export const` in server wiring and prevents leaking raw Firebase Admin clients |
| Vitest + TanStack Oracles | `npm run test` (`oracle-gaps` for mutant auditing) | Runs all unit and oracle invariant suites (68 tests) in ~5s without emulator overhead | Verifies business invariants, authorization boundaries, and bot command behavior immediately after refactors |
| `knip` | `npx knip --no-progress` | Detects unused exports, orphaned helper functions, and dead types left behind by module extraction | Caught orphaned `formValue` in `workspace-api.ts` and unnecessary `export` on internal types in `ports/` and `presentation/` |
| `oxfmt` | `npm run format:write` / `npm run format:check` | Formats and verifies 320+ config, source, and test files in <200ms | Eliminates formatting drift across bulk refactors |
| Paraglide i18n Compiler | `npm run i18n:compile` | Regenerates `src/interfaces/i18n/generated/*` cleanly | Prevents stale generated i18n files from tripping `tsc` or `check:dependencies` after Vite builds |

## Practical Workflow Rules

- **Verify in sequence after major refactors**:
  1. `npm run i18n:compile && npm run architecture:sync && npm run format:write`
  2. `npm run check:dependencies && npx tsc --noEmit && npm run lint:prepared`
  3. `./tooling/oracle-lint/node_modules/.bin/eslint --config tooling/oracle-lint/eslint.config.mjs src tests`
  4. `npm run format:check && npm run test && node --test tests/contracts/architecture.test.mjs tests/contracts/matrix.test.mjs`
  5. `npx knip --no-progress`
- **Avoid build/check race**: MUST NOT run `vite build` in parallel with `check:dependencies`; always run `npm run i18n:compile && npm run check:dependencies` after a build.
- **TypeScript 7 CLI vs JS API**: `typescript@7.1.2` provides the fast native CLI (`tsc`); SHOULD NOT depend on legacy JS compiler enums (`ts.ScriptTarget`) in ad-hoc Node ESM scripts.
- **Safe batch edits in Node**: When running inline Node scripts for bulk path rewrites, MUST use single-quoted heredocs (`node --input-type=module <<'EOF'`) so bash never expands backticks or `$` variables.
- **Container fallback when `pnpm` is absent**: Run the underlying scripts via `npm run ...` and invoke `./tooling/oracle-lint/node_modules/.bin/eslint` directly without modifying `package.json`.

## Retirement gate

When migrating server wiring, move Oracle coverage to the registered replacement boundaries before removing legacy rules. Preserve binding/alias checks, named exports and server-client isolation; do not disable checks to make migration pass.
