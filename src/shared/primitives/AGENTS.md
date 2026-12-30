# Context: Shared — Primitives (`src/shared/primitives`)

## Purpose
Pure, business-agnostic technical values and validation helpers (`handle.ts`, `snapshot.ts`, `values.ts`).

## Owns
- Generic value validation and snapshot decoding primitives free of business vocabulary.

## Decides
- Strict parsing/validation contracts distinguishing valid records from corrupt data.

## Consumes
- Other files in `src/shared/primitives` only.

## Invariants
- Pure and deterministic with zero business vocabulary.

## Rejected Transitions
- Importing from `src/shared/kernel` (`primitive-isolation` rule).

## Failure Semantics
- Validate malformed snapshots and values fail-closed; never silently coerce corrupt records into missing records.

## Verification
- `pnpm check:architecture`
- `pnpm test` (`tests/oracles/domain-values.test.ts`)
