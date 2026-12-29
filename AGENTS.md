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
| `ARCHITECTURE.md` | Five-area model, flowcharts, trust boundaries, all 9 module contracts & transactions, generated dependency matrix | Never hand-edit between `<!-- architecture:begin -->` and `<!-- architecture:end -->`; run `pnpm architecture:sync` |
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
| Interfaces | `src/interfaces/` | TanStack routes (sole multi-module UI composer), channel entry points & server/client runtime wiring (`web/`, `messaging/`, `line/`, `telegram/`), `shadcn/` UI primitives, `i18n/`, `styles/` | `src/interfaces/AGENTS.md` |
| Infrastructure | `src/infrastructure/<area>/` | External SDKs, config validation, Firebase/LINE/Telegram/HTTP/Redis/Messaging/Observability clients | `src/infrastructure/AGENTS.md` |
| Shared | `src/shared/{primitives,kernel}/` | Pure values and agreed kernel concepts with `>= 2` independent direct consumers | `src/shared/AGENTS.md` |

### Registered Business Modules

| Module | Purpose | Consumes | Local Guide |
| --- | --- | --- | --- |
| `identity` | Account eligibility, external login bindings, handle ownership | — | `src/modules/identity/AGENTS.md` |
| `organization` | Organizations, memberships, invitations, hierarchical teams | `identity/directory.ports` | `src/modules/organization/AGENTS.md` |
| `enterprise` | Enterprises, organization affiliations, cross-org enterprise teams | `organization/access.ports`, `identity/directory.ports` | `src/modules/enterprise/AGENTS.md` |
| `collaboration` | Repository visibility (`private`/`internal`) and explicit access grants | `organization/access.ports`, `enterprise/scope.ports`, `identity/directory.ports` | `src/modules/collaboration/AGENTS.md` |
| `operations` | Contribution wallets & budgets, job grades, salary bands & version approvals, compensation, attendance & location policies, settlements, operational documents | `organization/access.ports` | `src/modules/operations/AGENTS.md` |
| `issues` | Repository-scoped numbered issues (`#N`), milestones, assignees, sub-issues, dependencies, comments | `collaboration/repository-access.ports`, `identity/directory.ports` | `src/modules/issues/AGENTS.md` |
| `discussions` | Repository-scoped numbered discussions (`#N`), categories, locks, Q&A answers, replies | `collaboration/repository-access.ports`, `identity/directory.ports` | `src/modules/discussions/AGENTS.md` |
| `project` | Owner-scoped numbered planning projects (`#N`), custom fields, iterations, draft & linked issue items | `organization/access.ports`, `issues/issue-access.ports`, `collaboration/repository-access.ports`, `identity/directory.ports` | `src/modules/project/AGENTS.md` |
| `notifications` | User notification inbox, thread subscriptions, and channel delivery preferences | `issues/issue-activity.events`, `discussions/discussion-activity.events`, `collaboration/repository-access.ports`, `identity/channel-binding.ports`, `identity/directory.ports` | `src/modules/notifications/AGENTS.md` |

## Non-Negotiable Rules

1. **Flat context layers**: Keep `domain/`, `ports/`, `application/`, `adapters/`, `presentation/`, and `infrastructure/` files directly under their layer directory without subdirectories.
2. **Pure domain & ports**: Keep `domain/`, `ports/*.ports.ts`, and `application/*.dtos.ts` independent of UI, infrastructure, and `platform/`.
3. **Explicit cross-context contracts**: Cross-context reads/writes go only through registered `consumes` contracts in `architecture.config.mjs`. Never read or write another context's Firestore collections.
4. **Server/client isolation**: Keep provider clients in `src/infrastructure/` and wire transactions lazily via `src/infrastructure/firebase/runtime.server.ts` and registered server entry points (`src/interfaces/{web,messaging,line,telegram}/*.server.ts`). Never import Admin SDKs from routes or expose server services to browser code.
5. **No secret or PII logging**: Never commit credentials or emulator data. Never log credentials, tokens, user data, or raw SDK errors.
6. **Authorized write transactions**: Recheck mutable authorization and eligibility facts inside the write transaction; never trust client roles or UI projections.
7. **Emulator alignment**: Use `demo-web-app` emulators locally and keep ports aligned with `firebase.json`.
8. **No generated edits or speculative abstractions**: Never hand-edit `src/routeTree.gen.ts`, `src/interfaces/i18n/generated/*`, or the generated block in `ARCHITECTURE.md`. Grow capabilities under their owner without parallel folders or forwarding barrels.
9. **Single-owner TanStack ecosystem & dependency gate**: Use registered TanStack libraries instead of hand-rolling equivalent infrastructure (Router, Start, Query, Table v9, Form, Pacer, Hotkeys, Markdown, Highlight). Every actively used package MUST be granted explicitly in `architecture.config.mjs` (`external`) and removed from `knip.json` `ignoreDependencies` so `knip` enforces real usage; never hand-roll fetch caches, `window` event buses, debounce timers, or raw HTML markdown rendering.
10. **Honest projections & single-purpose UI**: Keep domain views inside `src/modules/<module>/presentation/`; routes compose only. Omit unknown counts while loading (never flash fake `0`, raw UUIDs, or premature empty states before data resolves), and wire every rendered control to a verified server action.

### TanStack Ecosystem Gate

| Status | Packages | Canonical Home / Rule |
| --- | --- | --- |
| Active (gated by `knip` + `architecture.config.mjs`) | `@tanstack/react-start`, `@tanstack/react-router`, `@tanstack/react-query`, `@tanstack/react-table` (v9 `useTable` + explicit features), `@tanstack/react-form`, `@tanstack/react-pacer`, `@tanstack/react-hotkeys`, `@tanstack/markdown`, `@tanstack/highlight` | Start/Router in `routes/` & `router.tsx`; Query in `__root.tsx`, `*.query-options.ts`, `routes/-workspace.ts`; Markdown/Highlight in `src/interfaces/shadcn/markdown.tsx` (`allowHtml={false}` + URL-scheme guard); Table/Form/Pacer/Hotkeys in module `presentation/`. |
| Tooling (active) | `@tanstack/devtools-vite`, `@tanstack/oxlint-config`, `@tanstack/oxfmt-config`, `@tanstack/oracles` | Configured in `vite.config.ts`, `oxlint.config.ts`, `oxfmt.config.ts`, and `tooling/oracle-lint/`. |
| Gated-off / On-demand (`knip.json` `ignoreDependencies`) | `@tanstack/react-store`, `@tanstack/react-virtual`, `@tanstack/charts`, `@tanstack/react-db` (`rc`), `@tanstack/ai` | Do NOT import speculatively. `react-store` backs Table v9 internally (no parallel app store); adopt `virtual` when rendered lists exceed ~100 rows, `charts` for real analytics views, `db` only for local-first relational sync, and `ai` only when an AI feature is explicitly requested. |

## Default Change Workflow

1. **Identify ownership first**: Determine the user action, the business facts it changes, and who can reject it. Inspect that owner's `AGENTS.md`, existing use case, callers, and tests before creating files. For display-only changes, prefer a projection.
2. **Reuse across entry points**: Share operations across Web, LINE, and Telegram. Add a port only for a real external capability. Prefer existing providers and dependencies. Split a context only for independent decision authority.
3. **Trace impact and prove invariants**:
   - Trace affected imports and consumers via TypeScript references, verify cross-area edges with `pnpm check:dependencies`, and audit dead exports with `npx knip`.
   - For authorization, concurrency, or replay risks: record the invariant and independent expected outcome first, then exercise a counterexample in `tests/oracles/` or `tests/integration/`.
   - When changing flows or cross-area imports: review the diagrams in `ARCHITECTURE.md`, check `architecture.config.mjs` and `.dependency-cruiser.mjs`, and never add a dependency solely to match a diagram.
   - When changing policy/boundaries: update both accepted and rejected cases in `tests/contracts/architecture.test.mjs`, run `pnpm architecture:sync` if cross-area edges changed, and run `pnpm check:architecture` before `pnpm check`.
4. **Audit diff before finishing**: Remove duplicate decisions, mirrored UI state, unused contracts, superseded paths, and premature shared abstractions.

## Verification Checklist

- **Any code change**: `pnpm check`
- **Boundary, path, or import change**: `pnpm check:architecture` (and `pnpm architecture:sync` if cross-area edges changed)
- **Config, Firebase, transaction, or composition change**: `pnpm firebase:exec 'pnpm test:integration'`
- **Platform request/session/authorization change**: Review `src/platform/AGENTS.md`; verify denial, exact expiry boundaries, and concurrent request isolation
- **Operations finance/workforce/document change**: Run Operations unit & oracle tests (`tests/unit/{wallet,salary-band,compensation,settlement-flow,attendance-location,operations}.test.ts`, `tests/oracles/{budget,workforce}.test.ts`) and emulator tests (`tests/integration/{wallet,attendance,document}.test.ts`); verify independent Owner approval, salary-band bounds, and wallet settlement consistency
- **Browser / UI behavior change**: `pnpm test:e2e`
