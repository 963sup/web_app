# Context: Infrastructure — HTTP (`src/infrastructure/http`)

## Purpose
Shared transport primitives for request timeouts, cancellation, safe retries, and error normalization.

## Owns
- Provider-agnostic HTTP transport wrappers (`*.server.ts` / `*.client.ts`).

## Decides
- Timeout, abort signal propagation, and error normalization behavior at the transport layer.

## Consumes
- None (`uses: []`).

## Invariants
- Redact sensitive headers and tokens before normalizing or surfacing transport errors.

## Rejected Transitions
- Storing provider credentials here.
- Importing other infrastructure areas or business modules.
- Retrying non-idempotent requests automatically.

## Failure Semantics
- Retry only operations proven idempotent and safe to repeat; propagate cancellation and timeout failures explicitly.

## Verification
- `pnpm test` and `pnpm check:architecture`
