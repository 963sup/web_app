# Context: GitHub Workflows (`.github/workflows`)

## Purpose
Continuous integration pipelines enforcing repository checks, Firebase Emulator integration tests, and Playwright E2E checks on every commit.

## Owns
- Workflow YAML definitions governing CI jobs, toolchain pinning, and per-job GitHub Actions `permissions`.

## Decides
- Which verification jobs gate each commit and the exact toolchain versions executed in CI (`node 26.15.0`, `pnpm 12.29.0`, `JDK 25`).

## Consumes
- Root `package.json` scripts (`pnpm check`, `pnpm firebase:exec 'pnpm test:integration'`, `pnpm test:e2e`).

## Invariants
- Grant minimal `permissions` per job.
- Verify CI status against the exact commit SHA.
- Pin exact Node (`26.15.0`), pnpm (`12.29.0`), and JDK (`25`) versions matching repository requirements.

## Rejected Transitions
- Auto-rewriting `ARCHITECTURE.md` inside CI.
- Broadening token permissions or printing secrets in workflow logs.

## Failure Semantics
- Architecture doc drift must fail the CI job and require a reviewed `pnpm architecture:sync` commit rather than silent mutation.
- Any non-zero exit from architecture, emulator, or E2E steps fails the workflow immediately.

## Verification
- `pnpm check`, `pnpm firebase:exec 'pnpm test:integration'`, and `pnpm test:e2e`
