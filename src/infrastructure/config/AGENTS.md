# Context: Infrastructure — Config (`src/infrastructure/config`)

## Purpose
Server-only environment parsing, validation, and emulator target configuration (`env.server.ts`, `identity.server.ts`).

## Owns
- Typed parsed runtime configuration derived from explicit environment inputs.

## Decides
- Whether supplied environment values form a valid, non-contradictory runtime configuration.

## Consumes
- None (`serverOnly: true`, `uses: []`).

## Invariants
- Use `*.server.ts` filenames only.
- Accept explicit inputs rather than hidden global reads.
- Keep SDK client construction inside provider areas (`firebase/`, `line/`, `telegram/`, etc.).

## Rejected Transitions
- Adding `*.client.ts` files or importing any other infrastructure area.
- Allowing emulator host overrides in non-local environments.
- Logging secrets, tokens, or raw environment dumps.

## Failure Semantics
- Fail closed immediately on missing, malformed, or contradictory environment variables.

## Verification
- `tests/unit/infrastructure.test.ts`
- `pnpm test` and `pnpm check:architecture`
