# Context: Platform — Request (`src/platform/request`)

## Purpose
Minimal, immutable per-request identity contract (`context.contract.ts`) constructed and frozen at trusted server boundaries.

## Owns
- `RequestContext` shape (`requestId` and minimal internal principal).

## Decides
- Construction-time validity of `requestId` and immutability of the request envelope.

## Consumes
- None (`platform.request` allows zero peer imports).

## Invariants
- Fresh `RequestContext` is created and frozen per request at a trusted server boundary.

## Rejected Transitions
- Embedding credentials, provider payloads, tenant guesses, or business roles in `context.contract.ts`.
- Importing any peer platform capability.

## Failure Semantics
- Blank `requestId` rejects immediately at construction.

## Verification
- `tests/unit/platform.test.ts`
- `pnpm test` and `pnpm check:architecture`
