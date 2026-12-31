# Context

## Purpose

Own organization pay policies and effective hourly rates.

## Owns

- operationsPayPolicies and operationsCompensations in adapters/compensation-record.outbound.ts
- presentation/compensation-panel.components.tsx

## Decides

- compensation in application/compensation-compensation.commands.ts and application/compensation-record.services.ts

## Consumes

- organization/access.ports and workforce/job.ports in the same transaction.

## Invariants

Validate complete active family coverage, positive integer bases and nonnegative basis points. Apply both compound factors using exact integer arithmetic and round once. Require a different owner to approve a policy. Recheck assignment, membership, policy version and previous pay. Reductions require a consent reference. Keep rate events immutable and scoped by membership revision.

## Rejected Transitions

Reject stale reviews, duplicate decisions, missing consent and unauthorized writes. Do not infer approval from a job title.

## Failure Semantics

A failed pay transition aborts the entire assignment or policy transaction. A payroll interval containing a rate boundary has no single applicable rate.

## Verification

Run tests/unit/pay-policy.test.ts, tests/unit/compensation.test.ts, tests/oracles/workforce.test.ts, tests/integration/governance.test.ts and tests/e2e/workforce.spec.ts.
