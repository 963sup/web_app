# Context: Platform — Audit (`src/platform/audit`)

## Purpose
Provider-neutral, append-only audit trail sink (`sink.contract.ts`, `sink.port.ts`, `record.server.ts`) written inside the owning business transaction.

## Owns
- Write-only `AuditSink` (`append`) contract/port and `recordAudit` validation/freezing boundary helper.

## Decides
- Whether an audit entry has valid action slug, scope, target, timestamps, and free-of-secrets summary keys.

## Consumes
- `request/*.contract.ts` only.

## Invariants
- Entries are immutable and deep-frozen before passing to `AuditSink.append`.
- Adapters persist via `tx.create` only (append-only).
- Audit querying, retention policies, and viewer authorization belong in a dedicated business module, never here.

## Rejected Transitions
- Update or delete mutations on audit records.
- Putting secrets, tokens, cookies, credentials, emails, phone numbers, GPS coordinates, raw payloads, or raw SDK errors in audit summaries.
- Importing peer platform capabilities other than `request/*.contract.ts`.

## Failure Semantics
- Forbidden summary keys or malformed metadata reject fail-closed inside `recordAudit` before the transaction commits.

## Verification
- `tests/unit/platform-foundations.test.ts`
- `tests/oracles/platform-foundations.test.ts`
- `pnpm test` and `pnpm check:architecture`
