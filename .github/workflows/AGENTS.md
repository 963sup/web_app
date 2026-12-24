# GitHub Workflows (`.github/workflows`)

## Role

Continuous integration pipelines enforcing `pnpm check`, Firebase Emulator integration tests, and Playwright E2E checks on every commit.

## Rules

- Reuse `pnpm check` and the exact pinned Node (`26.15.0`), pnpm (`12.29.0`), and JDK (`25`) toolchain.
- Grant minimal GitHub Actions `permissions` per job.
- Run architecture, emulator integration, and browser E2E checks, and verify workflow status against the exact commit SHA.

## Must Not

- Auto-rewrite `ARCHITECTURE.md` in CI (CI must fail on drift and require a reviewed `pnpm architecture:sync` commit).
- Expose secrets in workflow logs or broaden token permissions unnecessarily.

## Verification

- `pnpm check`, `pnpm firebase:exec 'pnpm test:integration'`, and `pnpm test:e2e`
