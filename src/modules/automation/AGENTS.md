# Context: Repository Actions

## Purpose
Run authorized repository workflows manually or on registered domain events through a decoupled trigger/action orchestration ledger.

## Owns
Workflow definitions, immutable revisions, independent Grant aggregates, TriggerReceipt idempotency records, runs with persisted step ledgers, and audit evidence.

## Decides
Publish, enable, disable, issue/revoke grants, admit via receipts, execute, settle, and reconcile uncertain commits. Web supplies transactions and static registries. Collaboration resolves current repository delegation. Issues classifies milestone freshness and owns tracking uniqueness. Follow SPEC.md.

## Consumes
Collaboration repository access and Issues milestone tracking ports.

## Invariants
Only effective definition changes publish revisions and revoke prior grants. Disabling preserves active grants. Each re-approval mints a new grant UUID. Pin every run to its monotonic `number`, immutable revision, actor, trigger receipt, `rerunOf` lineage (`attempt === 1` iff `rerunOf === null`), and (for events) exact grantId. Persist step outcomes directly on the Run instead of reconstructing logs. Commit issue effects, step ledger, and run settlement atomically. Re-runs always execute as the current actor and never reuse stale grants.

## Rejected Transitions
Reject legacy embedded `approval`/`version` snapshots, runs missing `number`/`rerunOf`, stale `generation` writes, conflicting receipt replays, new dispatches while disabled, direct retries or re-runs on `needs_reconciliation` runs, re-runs of non-failed runs, and reconciliation of non-uncertain runs. Never transfer a run across revisions or grants, or reopen a completed run.

## Failure Semantics
Resolve TriggerReceipts before new admission checks. Recheck grant status, ownership scope, and delegated authority at write time. Classify errors strictly into `retryable` (keep active for retry), `terminal` (settle as failure), or `uncertain` (mark `needs_reconciliation` until settled by authorized `reconcile`). Distinguish stale events, incomplete reads, and empty results.

## Verification
Follow SPEC.md §5. Reuse one primary check per risk. Keep lifecycle laws independent in `tests/oracles/automation.test.ts`, Firestore transaction evidence in `tests/integration/automation.test.ts` and `tests/integration/roles.test.ts`, and visible UI checks in `tests/e2e/automation.spec.ts`. Run repository gates.
