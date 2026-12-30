# Context: Scripts (`scripts`)

## Purpose
Small repository automation entry points (`check-structure.mjs`, `architecture-docs.mjs`, `firebase.sh`) enforcing architecture policy and managing local Firebase Emulator execution.

## Owns
- Repository CLI wrappers for structure checking, `ARCHITECTURE.md` generation/drift verification, and emulator bootstrapping.

## Decides
- Java runtime selection for local/Box/CI emulator runs (preferring `.data/dev/java25/` when present).
- Process exit status for architecture verification and doc-drift checks.

## Consumes
- `architecture.config.mjs` (sole policy source; imported directly).
- Installed CLI tools (`depcruise`, `firebase`).

## Invariants
- Keep entry points thin and delegate heavy work to installed tools.
- Verify Java major version `25` (JDK 25 LTS only) before launching emulators.

## Rejected Transitions
- Duplicating path, layer, or registry rules inside `scripts/` instead of importing `architecture.config.mjs`.
- Placing application runtime code inside `scripts/`.
- Silently ignoring dependency violations or invalid doc markers.

## Failure Semantics
- Fail non-zero immediately on tool errors, drift, missing JDK 25, or invalid markers.
- Both pass and fail exit paths must be deterministic and verified.

## Verification
- `pnpm check:architecture`
- `node --test tests/contracts/architecture.test.mjs tests/contracts/matrix.test.mjs`
