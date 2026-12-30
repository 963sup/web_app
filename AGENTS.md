# Context

## Purpose
Repository-wide operating contract for `web_app`, an enterprise governance, ERP operations, knowledge management, and document versioning platform across Web (TanStack Start), LINE, and Telegram. Establishes ownership boundaries, source-of-truth hierarchy, and global invariants; child `AGENTS.md` files add only narrower knowledge absent here.

## Owns
- **Source-of-truth registry**:
  - `architecture.config.mjs` — machine-enforced file path whitelist, layer grants, `contexts` (`purpose`/`owns`/`decides`/`consumes`), `platform`, `infrastructure`, `serverScopes`, `external`.
  - `ARCHITECTURE.md` — five-area design, diagrams, trust boundaries, generated dependency matrix (`<!-- architecture:begin -->` .. `<!-- architecture:end -->`).
  - `package.json` — pinned toolchain (`node 26.15.0`, `pnpm 12.29.0`) and canonical scripts.
  - `src/routeTree.gen.ts`, `src/interfaces/i18n/generated/*` — build-generated outputs.
  - `**/AGENTS.md` — nested context contracts; read the target directory chain before editing.
- **Five-area placement map**:
  - `src/modules/<module>/` — business facts, policies, use cases, adapters, presentation, module DI/config, tests (`identity`, `organization`, `enterprise`, `collaboration`, `operations`, `issues`, `discussions`, `project`, `notifications`, `social`, `achievements`, `my-work`).
  - `src/platform/<capability>/` — provider-neutral cross-entry runtime mechanisms (`request`, `session`, `authorization`, `execution`, `audit`).
  - `src/interfaces/` — routes, channel entry points, server/client composition wiring, `shadcn/`, `i18n/`, `styles/`.
  - `src/infrastructure/<area>/` — external SDKs and technical port implementations (`config`, `firebase`, `redis`, `line`, `telegram`, `http`, `messaging`, `observability`).
  - `src/shared/{primitives,kernel}/` — pure values/concepts shared by `>= 2` independent direct consumers.

## Decides
- Start with `pnpm agent focus Symbol [paths]` or `pnpm agent plan [paths]` (defaults to Git changes). Read each listed contract parent-first once per digest in this session. Treat graph hits as hints, confirm edits with native TS LSP references. Focus extracts bounded native AST declarations and one relevant Intent brief. Load only matching `pnpm exec intent load <id>`. Use `pnpm agent pack <files>` only for missing structural context.
- **First principles & Occam's razor**: decompose to verified facts, explicit constraints, and causal invariants; separate facts from assumptions (name any missing critical variable); pick the fewest moving parts that satisfy all constraints; justify added complexity with a concrete failure mode; omit filler.
- **Change ownership**: identify user action, mutated business facts, and rejecting authority before editing; inspect the owner's `AGENTS.md`, use case, callers, and tests first; prefer projections for display-only changes; share operations across Web/LINE/Telegram; split contexts only for independent decision authority.
- **TanStack ecosystem gate**:
  - Active (`knip` + `architecture.config.mjs` enforced): `@tanstack/react-start`, `@tanstack/react-router`, `@tanstack/react-query`, `@tanstack/react-table` (v9 `useTable`), `@tanstack/react-form`, `@tanstack/react-pacer`, `@tanstack/react-hotkeys`, `@tanstack/markdown`, `@tanstack/highlight`, plus tooling (`devtools-vite`, `oxlint-config`, `oxfmt-config`, `oracles`).
  - Gated-off (`knip.json` `ignoreDependencies`, do not import speculatively): `@tanstack/react-store` (Table v9 internal), `@tanstack/react-virtual` (~100+ rows), `@tanstack/charts` (real analytics), `@tanstack/react-db` (local-first relational sync), `@tanstack/ai` (explicit AI features only).

## Consumes
- Local toolchains and scripts declared in `package.json` (`pnpm install --frozen-lockfile`).
- Registered cross-area edges defined solely in `architecture.config.mjs` and `.dependency-cruiser.mjs`.

## Invariants
- Cross-context reads/writes go only through `consumes` contracts declared in `architecture.config.mjs`; never access another context's collections directly.
- Recheck mutable authorization and eligibility facts inside the write transaction; never trust client roles or cached UI projections.
- Keep provider SDKs and server credentials out of browser bundles; wire transactions lazily at trusted server boundaries.
- Never commit credentials or emulator data; never log secrets, tokens, cookies, PII, GPS coordinates, or raw SDK errors.
- Keep local Firebase emulators aligned with `demo-web-app` and `firebase.json` ports.
- Actively used packages must be granted in `architecture.config.mjs` (`external`) and removed from `knip.json` `ignoreDependencies`.
- Never flash fake `0` counts, raw UUIDs, or premature empty states while loading; every rendered control maps to a verified server action.
- Every nested `AGENTS.md` uses the exact 8 sections (`Purpose`, `Owns`, `Decides`, `Consumes`, `Invariants`, `Rejected Transitions`, `Failure Semantics`, `Verification`) and records only deltas absent from its parent.

## Rejected Transitions
- Hand-editing `src/routeTree.gen.ts`, `src/interfaces/i18n/generated/*`, or the generated block in `ARCHITECTURE.md`.
- Adding a dependency solely to match a diagram, or adding forwarding barrels / speculative abstractions / parallel folders.
- Hand-rolling fetch caches, `window` event buses, debounce timers, or raw HTML markdown rendering instead of registered TanStack owners.
- Weakening architecture, Oracle, or domain rules to make a change or failing test pass.

## Failure Semantics
- **Fail closed**: missing/invalid config, authorization, or corrupted state must reject explicitly; never substitute silent fallbacks or treat corrupt persisted snapshots as missing.
- **Idempotency & concurrency**: model replay safety, exact expiry boundaries, and transactional checks explicitly; verify authorization/concurrency/replay invariants with independent counterexamples in `tests/oracles/` or `tests/integration/`.
- **Drift & regressions**: boundary changes must update both accepted and rejected cases in `tests/contracts/architecture.test.mjs`; run `pnpm architecture:sync` only after reviewed cross-area changes.

## Verification
- After edits run `pnpm agent verify` (changed scope). Before delivery run `pnpm agent full` instead for all gates. Never skip required checks on tool failure.
- Install: `pnpm install --frozen-lockfile`
- Full gate: `pnpm check` (build, typecheck, lint, format:check, `check:architecture`, Vitest, Knip)
- Architecture & drift: `pnpm check:architecture` / `pnpm check:dependencies` / `pnpm architecture:sync`
- Unit/contract/oracle suites: `pnpm test`
- Emulator integration: `pnpm firebase:exec 'pnpm test:integration'` (Auth `19099`, Firestore `18080`, Storage `19199`, UI `14000`)
- Browser E2E: `pnpm test:e2e`
- Localization compile: `pnpm i18n:compile`
