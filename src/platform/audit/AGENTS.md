# Platform: Audit (`src/platform/audit`)

## Role

Provider-neutral, append-only audit trail sink (`sink.contract.ts`, `sink.port.ts`, `record.server.ts`) written inside the owning business transaction.

## Rules

- Expose write-only `AuditSink` (`append`) via `sink.contract.ts` (`import type` for contexts) and `sink.port.ts` (`import type` for `infrastructure/firebase/audit.server.ts`).
- Use `recordAudit` in server wiring (`src/interfaces/app/server/`) to validate action slugs, scope, target, and timestamps, deep-freeze the entry, and reject forbidden sensitive summary keys fail-closed.
- Keep audit querying, retention policies, and viewer authorization inside a dedicated business context (`contexts/`), never in `platform/audit`.

## Must Not

- Support update or delete mutations on audit records (`tx.create` only in adapters).
- Log secrets, tokens, cookies, credentials, emails, phone numbers, GPS coordinates, raw payloads, or raw SDK errors in audit summaries.
- Import external SDKs, `infrastructure/`, `contexts/`, or peer platform capabilities other than `request/*.contract.ts`.

## Verification

- `tests/unit/platform-foundations.test.ts`
- `tests/oracles/platform-foundations.test.ts`
- Run `pnpm test` and `pnpm check:architecture`
