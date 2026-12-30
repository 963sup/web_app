# Context: Repository Actions

## Purpose
Run the built-in milestone check within one repository.

## Owns
Workflow revisions, dispatch requests, runs and their audit records.

## Decides
Workflow edits and enablement, preview and execution transitions.

## Consumes
Repository access and Issues milestone tracking ports.

## Invariants
Pin each run to a revision and actor. Commit issue effects and completion together.

## Rejected Transitions
Reject stale edits, unauthorized dispatch, changed request keys and archived writes.

## Failure Semantics
Keep incomplete reads distinct from an empty result. Never repeat a committed effect.

## Verification
Run automation integration and mobile and desktop journeys plus repository gates.
