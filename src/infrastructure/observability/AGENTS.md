# Infrastructure: Observability (`src/infrastructure/observability`)

## Role

Structured operational logging and telemetry sinks (`logging.server.ts`, `@opentelemetry`).

## Rules

- Emit structured operational events with explicit, fixed fields (time, level, event).
- Keep browser (`*.client.ts`) and server (`*.server.ts`) sinks separate (`uses: []`).
- Accept injectable sinks so unit tests can verify emitted events deterministically.

## Must Not

- Log raw request payloads, credentials, session tokens, personal data (PII), GPS coordinates, or raw SDK errors.

## Verification

- `tests/unit/infrastructure.test.ts`
- Run `pnpm test` and `pnpm check:architecture`
