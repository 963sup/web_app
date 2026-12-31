# Context

## Purpose
Own active and completed attendance records, continuous repository work segments, repository location policies, and location verification evidence.

## Owns
- `attendance`, `attendance-segment`, `location-policy`, and `location-evidence` facts persisted in `operationsAttendances`, `operationsActiveAttendances`, `operationsAttendanceLocationPolicies`, and `operationsAttendanceLocationEvidence` via `adapters/attendance-record.outbound.ts`.
- `presentation/attendance-panel.components.tsx` for clock-in, transfer, clock-out, and location policy management.

## Decides
- `attendance` (`application/attendance-record.services.ts`, `domain/attendance-record.aggregates.ts`).

## Consumes
- None. `attendance` MUST NOT depend on `compensation`, `payroll`, or `finance`.

## Invariants
- Each account MUST have at most one active attendance record locked via `operationsActiveAttendances`.
- Segments MUST be continuous, non-overlapping, and bound to a non-empty `membershipRevision` captured at clock-in.
- Location evidence MUST satisfy freshness (`[-60s, +10s]`), accuracy (`<= maxAccuracy`), and geofence distance (`distance + accuracy <= radius`) when required.
- Completed attendance records remain immutable regardless of later membership changes.
- Preserve all four `operations*` attendance collection names and document keys.

## Rejected Transitions
- Clocking in while already clocked in, transferring to the same repository, or clocking out/transferring without an active record.
- Corrupt or inconsistent stored segment timelines.

## Failure Semantics
- Fail closed with explicit errors (`Denied`, `Already clocked in`, `No active attendance`, `Invalid attendance transition`, `Invalid transfer`, `Location required`, `Invalid location`, `Location accuracy insufficient`, `Outside geofence`, `Invalid attendance snapshot`, `Invalid attendance segments`).

## Verification
- Unit tests: `tests/unit/attendance-location.test.ts`, `tests/unit/operations.test.ts`.
- Integration tests: `tests/integration/attendance.test.ts`.
- Architecture & collection ownership: `tests/contracts/architecture.test.mjs`.
