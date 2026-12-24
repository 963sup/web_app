# web_app — AI Agent Guide

Primary operating manual for AI agents working in this repository. Keep all changes consistent with `architecture.config.mjs` (machine-enforced source of truth) and `ARCHITECTURE.md` (system design & boundaries).

## MUST — First Principles

- MUST decompose to verified facts, explicit constraints, and causal invariants only.
- MUST separate facts from assumptions; if a critical variable is missing, state the exact missing variable.
- MUST build the answer directly from those facts; ignore conventions, analogies, and unrequested best practices.

## MUST — Occam's Razor

- MUST select the solution with the fewest moving parts, steps, and assumptions that satisfies all constraints.
- MUST output the final answer, action, or artifact on line 1.
- MUST justify any added complexity with one concrete failure mode it prevents; otherwise delete it.
- MUST use minimum tokens required for unambiguous execution (bullets, table, or code/diff over prose).
- MUST omit greetings, question restatements, transitions, background explanations, and closing summaries.

## Source of Truth

| Artifact | Purpose | Edit Rule |
| --- | --- | --- |
| `architecture.config.mjs` | Legal file paths, layer grants, context ownership (`owns`/`decides`/`consumes`), platform/infrastructure registries | Edit only when adding/changing registered boundaries; update tests together |
| `ARCHITECTURE.md` | Five-area model, flowcharts, trust boundaries, cross-module relationships, generated dependency matrix | Never hand-edit between `<!-- architecture:begin -->` and `<!-- architecture:end -->`; run `pnpm architecture:sync` |
| `**/AGENTS.md` | Local rules, invariants, rejected transitions, and test entry points per directory | Always read the target directory's `AGENTS.md` before editing files inside it |
| `package.json` | Pinned toolchain (`node 26.15.0`, `pnpm 12.29.0`) and canonical verification commands | Install with `pnpm install --frozen-lockfile` |
| `src/routeTree.gen.ts`, `src/interfaces/i18n/generated/*` | Build-generated route tree and Paraglide i18n outputs | Never edit by hand; regenerate via build or `pnpm i18n:compile` |

## Commands

| Command | Scope |
| --- | --- |
| `pnpm install --frozen-lockfile` | Install exact pinned dependencies |
| `pnpm check` | Full gate: build, typecheck, lint, format check, `check:architecture`, Vitest suites, Knip |
| `pnpm check:architecture` | File path whitelist, dependency-cruiser graph, doc drift check, Oracle ESLint, `tests/contracts/*.test.mjs` |
| `pnpm check:dependencies` | Structure, import graph, usage, and `ARCHITECTURE.md` sync check |
| `pnpm architecture:sync` | Regenerate the mermaid graph and dependency matrix in `ARCHITECTURE.md` after reviewed cross-area changes |
| `pnpm test` | Unit, contract, and oracle Vitest suites (`tests/unit`, `tests/contracts`, `tests/oracles`) |
| `pnpm firebase:exec 'pnpm test:integration'` | Emulator integration tests (`demo-web-app`, Auth `19099`, Firestore `18080`, Storage `19199`, UI `14000`) |
| `pnpm test:e2e` | Playwright browser end-to-end tests (`tests/e2e`) |
| `pnpm i18n:compile` | Recompile localization catalogs from `messages/` |

## Five-Area Placement Map

Choose the owner before creating any file. Read the matching area's `AGENTS.md`.

| Area | Path | Owns | Local Guide |
| --- | --- | --- | --- |
| Modules | `src/modules/<module>/` | Business facts (`owns`), policy decisions (`decides`), aggregates, ports, use cases, adapters, presentation, single-module DI/config, tests | `src/modules/AGENTS.md` |
| Platform | `src/platform/<capability>/` | Provider-neutral cross-entry runtime mechanisms (`request`, `session`, `authorization`, `execution`, `audit`, `storage`, `tenancy`) | `src/platform/AGENTS.md` |
| Interfaces | `src/interfaces/` | TanStack routes (sole multi-module UI composer), channel-specific server/client wiring, route-local cross-module composition helpers, i18n, global styles | `src/interfaces/AGENTS.md` |
| Infrastructure | `src/infrastructure/<area>/` | External SDKs, config validation, Firebase/LINE/Telegram/HTTP/Redis/Messaging/Observability clients | `src/infrastructure/AGENTS.md` |
| Shared | `src/shared/{primitives,kernel}/` | Pure values and agreed kernel concepts with `>= 2` independent direct consumers | `src/shared/AGENTS.md` |

## Business ownership

Use the live `contexts` registry in `architecture.config.mjs` and the owning module’s `AGENTS.md`. Do not maintain a parallel module list. Read local SPEC.md when present.

## Non-Negotiable Rules

**UI:** MUST use shadcn primitives from `src/interfaces/shadcn/` for controls; no alternative UI primitive libraries or raw controls outside that directory. Semantic HTML layout remains allowed.

1. **Flat context layers**: Keep `domain/`, `ports/`, `application/`, `adapters/`, `presentation/`, and `infrastructure/` files directly under their layer directory without subdirectories.
2. **Pure domain & ports**: Keep `domain/`, `ports/*.ports.ts`, and `application/*.dtos.ts` independent of UI, infrastructure, and `platform/`.
3. **Explicit cross-context contracts**: Cross-context reads/writes go only through registered `consumes` contracts in `architecture.config.mjs`. Never read or write another context's Firestore collections.
4. **Server/client isolation**: Keep provider clients in `src/infrastructure/` and wire them lazily at trusted server entry boundaries. Never import Admin SDKs from routes or expose server services to browser code.
5. **No secret or PII logging**: Never commit credentials or emulator data. Never log credentials, tokens, user data, or raw SDK errors.
6. **Authorized write transactions**: Recheck mutable authorization and eligibility facts inside the write transaction; never trust client roles or UI projections.
7. **Emulator alignment**: Use JDK 25 LTS for Firebase emulators in local, Box and CI environments; allow Java 25 patch updates only. If Java is missing in Box, install JDK 25 under `.data/dev/java25/` (git-ignored) and verify the version before running emulator tests. Use `demo-web-app` emulators locally and keep ports aligned with `firebase.json`.
8. **No generated edits or speculative abstractions**: Never hand-edit `src/routeTree.gen.ts`, `src/interfaces/i18n/generated/*`, or the generated block in `ARCHITECTURE.md`. Grow capabilities under their owner without parallel folders or forwarding barrels.

## MUST — Evidence-driven Tool Selection

For repository analysis and changes, proactively select the smallest relevant tool set before drawing conclusions or editing. Do not wait for the user to name tools. Read-only inspection is not a reason to skip semantic analysis.

| Task trigger | Preferred evidence |
| --- | --- |
| Architecture, ownership, dependency boundaries | Live architecture registry, dependency-cruiser, relevant local guidance |
| AST, symbols, types, call signatures | Installed Native TypeScript API (`typescript/sync` or `typescript/async`, `typescript/ast`, Checker) |
| Definitions, references, cross-file impact | Native Language Service or LSP (`pnpm exec tsc --lsp --stdio`) |
| Cross-file rename/refactoring | Native LSP WorkspaceEdit; inspect edits before applying, then verify |
| Type correctness | `pnpm exec tsc --noEmit --incremental false` (or canonical `pnpm typecheck` when generation is needed) |
| Business decisions, invariants, rejected transitions | Owning context rules and relevant Oracle tests; targeted `oracle-gaps` when assessing test sensitivity |
| TanStack framework integration or unfamiliar framework APIs | `pnpm exec intent list` and `pnpm exec intent load <use>` as relevant |

- MUST inspect installed API declarations or CLI help when a capability is uncertain. Prefer native semantic evidence over text matching for semantic claims; grep/find remain useful for discovery.
- MUST execute applicable tools, not merely list commands or claim capability. Reuse relevant current evidence when the analyzed revision and inputs have not changed. Do not run unrelated tools or install dependencies just to satisfy this table.
- MUST distinguish executed checks, results, and unverified claims. If a preferred tool is unavailable or fails, record the concrete blocker, use a suitable fallback if possible, and state the remaining uncertainty.
- MUST perform a completion self-check for applicable triggers before reporting results. If relevant evidence was omitted, execute the missing check and revise affected conclusions before finishing. If blocked, report the omission explicitly; do not mark it passed.
- For substantive repository analysis or changes, include a compact evidence record in the final response: revision/scope, tool or check, observed result, and any skipped applicable check with reason. This is an agent operating contract, not proof that CI can observe agent tool usage.

## Default Change Workflow

1. **Identify ownership first**: Determine the user action, the business facts it changes, and who can reject it. Inspect that owner's `AGENTS.md`, existing use case, callers, and tests before creating files. For display-only changes, prefer a projection.
2. **Reuse across entry points**: Share operations across Web, LINE, and Telegram. Add a port only for a real external capability. Prefer existing providers and dependencies. Split a context only for independent decision authority.
3. **Trace impact and prove invariants**:
   - Trace affected imports and consumers using the evidence-driven tool selection contract above (use Graphify or Repomix when additional cross-module context is needed).
   - For authorization, concurrency, or replay risks: record the invariant and independent expected outcome first, then exercise a counterexample in `tests/oracles/` or `tests/integration/`.
   - When changing flows or cross-area imports: review the diagrams in `ARCHITECTURE.md`, check `architecture.config.mjs` and `.dependency-cruiser.mjs`, and never add a dependency solely to match a diagram.
   - When changing policy/boundaries: update both accepted and rejected cases in `tests/contracts/architecture.test.mjs`, run `pnpm architecture:sync` if cross-area edges changed, and run `pnpm check:architecture` before `pnpm check`.
4. **Audit diff before finishing**: Remove duplicate decisions, mirrored UI state, unused contracts, superseded paths, and premature shared abstractions.

## Verification Checklist

- **Any code change**: `pnpm check`
- **Boundary, path, or import change**: `pnpm check:architecture` (and `pnpm architecture:sync` if cross-area edges changed)
- **Config, Firebase, transaction, or composition change**: `pnpm firebase:exec 'pnpm test:integration'`
- **Platform request/session/authorization change**: Review `src/platform/AGENTS.md`; verify denial, exact expiry boundaries, and concurrent request isolation
- **Browser / UI behavior change**: `pnpm test:e2e`

## Server wiring

Use registered Web, Messaging and webhook entry points; keep module-owned orchestration and DI with the owner. Preserve transaction atomicity, explicit ports and private use-case composition. Do not create a global service locator. See `ARCHITECTURE.md` and `architecture.config.mjs` for enforceable boundaries.
