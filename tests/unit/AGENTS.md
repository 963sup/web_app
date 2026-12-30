# Context: Tests — Unit (`tests/unit`)

## Purpose
Fast, deterministic Vitest unit tests (`*.test.ts`, `*.test.tsx`) covering isolated logic, platform boundaries, provider parsers, and message catalogs.

## Owns
- Deterministic, offline unit fixtures (`*.tsx` when rendering React components).

## Decides
- Explicit input coverage for both valid decisions and rejected transitions.

## Consumes
- Pure functions, parsers, platform logic, and React components without live external providers.

## Invariants
- Inject explicit deterministic inputs (e.g. fixed epoch milliseconds).
- Run completely offline with zero network or emulator dependencies.

## Rejected Transitions
- Calling live network APIs or relying on wall-clock `Date.now()` flakiness.

## Failure Semantics
- Failures must reproduce identically across runs and timezones without retries.

## Verification
- `pnpm test`
