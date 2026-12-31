# Context: Workforce (organization positions)

## Purpose
Document positions and time-bounded assignments. See [SPEC.md](./SPEC.md) and the active registry in `architecture.config.mjs`. No enterprise assignments.

## Owns
Own workforceCatalog, workforceSeats, workforceAssignments, workforcePrimary and workforceReceipts. Owners maintain families and positions. Resolve job codes through workforce/job.ports. Keep codes immutable and record revisions, receipts and audits atomically.

## Decides
Position lifecycle, assignment conflicts, reporting cycles and effective occupancy. No permission or salary decisions.

## Consumes
Organization membership revisions, team identities and account eligibility. Enterprise eligibility needs a new authoritative contract before enterprise rollout.

## Invariants
Separate scope, position, person and system role. Use half-open intervals, stable identifiers and transactionally revalidated eligibility. Preserve the historical assignment after departure.

## Rejected Transitions
Reject cross-scope reporting, overlapping regular occupants, stale revisions, implicit grants and automatic reassignment after rejoining.

## Failure Semantics
Fail closed on unavailable authority. Distinguish unknown eligibility from vacancy. Do not publish partial transitions.

## Verification
Run `pnpm check:architecture` and the positions integration suite. Implement the scenario matrix in SPEC.md before activating each feature.

See the [salary matrix](../compensation/SPEC.md#salary-matrix). Workforce owns job families and positions. Compensation reads workforce/job.ports and owns policy and pay decisions.
