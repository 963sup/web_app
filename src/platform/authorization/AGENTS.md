# Context: Platform — Authorization (`src/platform/authorization`)

## Purpose
Provider-neutral authorization gate (`gate.server.ts`) enforcing an owner-supplied decision against an authenticated `RequestContext`.

## Owns
- The `gate` runtime enforcement contract requiring an explicit boolean `true` approval from the owning module.

## Decides
- Allow/deny gating outcome for a request given the owner's `decide` callback result.

## Consumes
- `request/*.contract.ts` only.

## Invariants
- Requires an authenticated principal and explicit boolean `true` from the owner's `decide` callback.
- Request-time gating never replaces write-time rechecks inside the owning module's transaction.

## Rejected Transitions
- Inferring permissions from session fields, role strings, or UI projections.
- Importing `platform/session/`.

## Failure Semantics
- Returns `null` on denial; propagates unexpected exceptions thrown by `decide` without swallowing them into allow/deny.

## Verification
- `tests/unit/platform.test.ts`
- `pnpm test` and `pnpm check:architecture`
