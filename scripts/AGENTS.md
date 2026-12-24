# Scripts (`scripts`)

## Role

Small repository automation entry points (`check-structure.mjs`, `architecture-docs.mjs`, `firebase.sh`) that enforce architecture policy and manage local emulator execution.

## Rules

- Keep entry points small and delegate heavy work to installed tools (`depcruise`, `firebase`, etc.).
- Firebase Emulator uses JDK 25 LTS only (local, Box and CI); prefer the existing `.data/dev/java25/` installation when present. Verify Java major version 25 before running emulators.
- Import architecture policy directly from `architecture.config.mjs` at the repository root — never duplicate path or layer rules.
- Fail non-zero immediately on tool errors, drift, or invalid markers, and verify both pass and fail exit paths.

## Must Not

- Place application runtime code inside `scripts/`.
- Bypass `architecture.config.mjs` or silently ignore dependency violations.

## Verification

- `pnpm check:architecture`
- `node --test tests/contracts/architecture.test.mjs tests/contracts/matrix.test.mjs`
