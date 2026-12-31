# Context: GitHub Workflows (`.github/workflows`)

## Purpose
Continuous integration pipelines enforcing repository checks, Firebase Emulator integration tests, and Playwright E2E checks on every commit.

## Owns
- Workflow YAML definitions governing CI jobs, toolchain pinning, and per-job GitHub Actions `permissions`.

## Decides
- Which verification jobs gate each commit and the CI runtime configuration declared in `verification.yml` (`node-version-file: .node-version`, `package.json` `packageManager`, Temurin JDK `25`).

## Consumes
- Root `package.json` scripts (`pnpm check`, `pnpm firebase:exec 'pnpm test:integration'`, `pnpm test:e2e`).

## Invariants
- Grant minimal `permissions` per job.
- Verify CI status against the exact commit SHA.
- Keep `.node-version` and `package.json` `packageManager` aligned with `verification.yml` (currently absent from workspace; resolve before relying on CI).

## Rejected Transitions
- Auto-rewriting `ARCHITECTURE.md` inside CI.
- Broadening token permissions or printing secrets in workflow logs.

## Failure Semantics
- Architecture doc drift must fail the CI job and require a reviewed `pnpm architecture:sync` commit rather than silent mutation.
- Any non-zero exit from architecture, emulator, or E2E steps fails the workflow immediately.

## Verification
- `pnpm check`, `pnpm firebase:exec 'pnpm test:integration'`, and `pnpm test:e2e`
