# Context

## Purpose
Repository-wide operating contract for `web_app`, an enterprise governance, ERP operations, knowledge management, and document versioning platform across Web (TanStack Start), LINE, and Telegram. **Nested hierarchy (Clean Break)**: global rules, invariants, and cross-area boundaries live here (or in `architecture.config.mjs`); child `AGENTS.md` files carry only local deltas that cannot be derived from their parent or enforced by config/tests.

## Owns
- **Source-of-truth registry**:
  - `architecture.config.mjs` — machine-enforced file path whitelist, layer grants, `contexts` (`purpose`/`owns`/`decides`/`consumes`), `platform`, `infrastructure`, `serverScopes`, `external`.
  - `ARCHITECTURE.md` — five-area design, diagrams, trust boundaries, generated dependency matrix (`<!-- architecture:begin -->` .. `<!-- architecture:end -->`).
  - `package.json` — `engines.node` (`>=22.0.0`) and canonical scripts (CI Node 26.15.0, pnpm@12.29.0).
  - `src/routeTree.gen.ts`, `src/interfaces/i18n/generated/*` — build-generated outputs.
  - `**/AGENTS.md` — nested context contracts; read the target directory chain before editing.
- **Five-area placement map** (exact registries live solely in `architecture.config.mjs`):
  - `src/modules/<module>/` — business facts, policies, use cases, adapters, presentation, module DI/config, tests (`contexts`).
  - `src/platform/<capability>/` — provider-neutral cross-entry runtime mechanisms (`platform`).
  - `src/interfaces/` — routes, channel entry points, server/client composition wiring, `shadcn/`, `i18n/`, `styles/`.
  - `src/infrastructure/<area>/` — external SDKs and technical port implementations (`infrastructure`).
  - `src/shared/{primitives,kernel}/` — pure values/concepts shared by `>= 2` independent direct consumers.

## Decides
- GitHub Mobile parity: verify each interaction in official iOS/Android docs, changelogs or app captures before shipping. Record source, platform and gaps in review. Web support alone is insufficient. Keep unverified controls off mobile, preserve governance and data, remove superseded paths, and test mobile and desktop separately.
- Ship the smallest end-to-end behavior. Reuse contracts, ports and UI, preserve authorization and invariants, and verify before extending.
- Read applicable guidance once. Use `pnpm agent plan [paths]` or `pnpm agent focus Symbol [paths]` when scope is unclear. Request a specific Intent brief only when needed.
- **First principles & Occam's razor**: decompose to verified facts, explicit constraints, and causal invariants; separate facts from assumptions (name any missing critical variable); pick the fewest moving parts that satisfy all constraints; justify added complexity with a concrete failure mode; omit filler.
- **Change ownership**: identify user action, mutated business facts, and rejecting authority before editing; inspect the owner's `AGENTS.md`, use case, callers, and tests first; prefer projections for display-only changes; share operations across Web/LINE/Telegram; split contexts only for independent decision authority.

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
- Every nested `AGENTS.md` uses the exact 8 sections (`Purpose`, `Owns`, `Decides`, `Consumes`, `Invariants`, `Rejected Transitions`, `Failure Semantics`, `Verification`), omits parent rules, and references `architecture.config.mjs` instead of copying registries.
- Machine-checkable boundaries belong in `scripts/check-structure.mjs`, `.dependency-cruiser.mjs`, or `tests/contracts/architecture.test.mjs` scanning whole directories—never rely on prose alone or narrow file allowlists.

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
- Run `pnpm agent verify [paths]` for the affected scope. Omit paths to include all changes. Use `pnpm agent full` for release or cross-cutting changes. Reuse passing checks until their inputs change.
- Test rejection, concurrency and replay for affected policies. Preserve full CI coverage.

## Documentation changes

When changing observable behavior, reconcile the owning SPEC with callers and rejection tests. Keep rationale and recovery trade-offs in DESIGN. Link shared rules instead of duplicating them. Use the README status vocabulary. Record unresolved product choices explicitly and keep generated architecture sections generated.
