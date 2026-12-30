# Context: Shared — Kernel (`src/shared/kernel`)

## Purpose
Stable cross-context domain concepts agreed upon by `>= 2` independent business owners (currently `repository-id.ts`).

## Owns
- Shared domain identifier/concept types whose meaning and change policy are jointly governed across owning contexts.

## Decides
- Shared canonical representations and invariants for cross-context concepts (with owning/consuming contexts documented).

## Consumes
- `src/shared/kernel` and `src/shared/primitives` only.

## Invariants
- Add a concept only when independent context owners agree on both meaning and change policy.
- Cover invariants with deterministic tests.

## Rejected Transitions
- Hiding single-context policies inside kernel types.

## Failure Semantics
- Invalid identifiers fail construction explicitly without silent fallback or coercion.

## Verification
- `pnpm check:architecture`
- `pnpm test` (`tests/oracles/domain-values.test.ts`)
