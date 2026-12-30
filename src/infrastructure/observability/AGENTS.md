# Context: Infrastructure — Observability (`src/infrastructure/observability`)

## Purpose
Structured operational logging and telemetry sinks (`logging.server.ts`, `@opentelemetry`).

## Owns
- Structured log event schema (fixed fields: time, level, event) and injectable sink interfaces.

## Decides
- Operational event formatting and runtime separation between browser (`*.client.ts`) and server (`*.server.ts`) sinks.

## Consumes
- None (`uses: []`).

## Invariants
- Emit structured events using explicit, fixed fields only.
- Accept injectable sinks so unit tests verify emitted events deterministically.

## Rejected Transitions
- Logging raw request payloads, credentials, session tokens, PII, GPS coordinates, or raw SDK errors.
- Mixing browser and server sinks.

## Failure Semantics
- Forbidden or unstructured payload fields must not be emitted; keep telemetry strictly isolated from business-flow control.

## Verification
- `tests/unit/infrastructure.test.ts`
- `pnpm test` and `pnpm check:architecture`
