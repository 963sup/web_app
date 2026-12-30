# Context: Tests — Oracles (`tests/oracles`)

## Purpose
Property-based and invariant oracle suites verifying domain laws and reproducible counterexamples across contexts via Vitest and `fast-check`.

## Owns
- Independent oracle specifications and reproducible failure seeds.

## Decides
- Boundary threshold suites and property laws derived from business invariants.

## Consumes
- `fast-check` and pure domain/application entry points under test.

## Invariants
- Derive expected outcomes independently from the business invariant.
- Test boundary thresholds together with both adjacent values (`threshold - 1`, `threshold`, `threshold + 1`).
- Record reproducible seeds for discovered counterexamples.

## Rejected Transitions
- Calling the implementation under test (or copied helper logic) as its own oracle.
- Depending on live network or external services.

## Failure Semantics
- Any invariant violation reports a reproducible deterministic counterexample seed without relying on external state.

## Verification
- `pnpm test`
