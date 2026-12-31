# Context: Repository Actions

## Purpose
Run the repository milestone check manually or on milestone closure.

## Owns
Workflow definitions, immutable revisions, approval grants, dispatch receipts, runs and audit evidence.

## Decides
Publish, enable, disable, approve, revoke, accept, resume, finish and reconcile uncertain commits. Web supplies transactions. Collaboration resolves the current repository delegation. Issues classifies the milestone as current, expired or missing. Follow SPEC.md §§5–7 and 10–11.

## Consumes
Collaboration repository access and Issues milestone tracking ports. Issues owns tracking uniqueness.

## Invariants
Only definition changes publish revisions. Pin each run to its revision, actor and trigger. Event runs require the original grant. Commit issue effects and completion together.

## Rejected Transitions
Reject stale management writes, conflicting replays and new dispatches while disabled. Never transfer a run to another revision or grant, or reopen a completed run.

## Failure Semantics
Resolve receipts before new admission checks. Recheck authority at write time. Distinguish stale events, incomplete reads and empty results. Reconcile uncertain effects before retrying.

## Verification
Follow SPEC.md §11. Reuse one primary check per risk. Keep lifecycle laws independent, transaction evidence in emulators and browser checks limited to visible behavior. Run repository gates.
