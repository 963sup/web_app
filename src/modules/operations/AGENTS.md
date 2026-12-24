# Context: Operations (`src/contexts/operations`)

## Registry

- **Purpose**: Govern workforce, physical assets, budgets, documents and license seats
- **Owns**: `worker`, `engagement`, `assignment`, `asset`, `allocation`, `work-location`, `attendance`, `movement`, `workforce`, `physical`, `finance`, `budget`, `information`, `document`, `intangible`, `license`
- **Decides**: `schedule`, `attendance`, `workforce`, `physical`, `work-location`, `budget`, `document`, `license`
- **Consumes**: `organization/access.ports`, `collaboration/repository-access.ports`
- **Publishes**: none

## Data Ownership

All collections live under `operations/{org}/`:

- **Workforce & Physical**: `workers`, `terms` (engagements), `links`, `assets`, `bookings`, `calendars/{scope}/entries`
- **Locations & Attendance**: `places`, `sites`, `duty`, `changes`, `receipts`
- **Finance / Information / Intangible**: `budgets`, `funding`, `documents`, `revisions`, `licenses`, `resourceChanges`

## Vocabulary & Invariants

- Keep all five resource categories (`Workforce`, `Physical`, `Finance`, `Information`, `Intangible`) in vocabulary, while keeping `domain/` and `application/` files flat with existing business names and role suffixes (no category prefixes or subdirectories).
- Read live organization and repository authority through registered queries inside the same Firestore transaction; preserve stable `RepositoryId` across catalog writes.
- A `Worker` need not have a login account; work assignments never grant repository access. Only organization owners manage resource configurations; repository summaries omit worker names and account links.
- Half-open intervals `[start, end)` in epoch milliseconds govern schedules, licenses, and allocations; cancellations/early ends remove calendar index entries while preserving historical records.
- Attendance uses the organization worker as consistency boundary, committing `duty`, immutable `changes`, and replay `receipts` in one transaction. Exit remains possible using the entry geofence snapshot even after assignment expiry. Coordinates are never projected in history or chat replies.
- Finance uses integer minor units (TWD yuan / USD cents); Information enforces optimistic head version matching with immutable revisions (body `<= 8000` UTF-16 units); Intangible caps licenses at 1–100 membership-revision-bound seats and prunes stale seats before writes.
- Resource writes deduplicate replays by `(org, actor, requestUuid)`: identical intent returns the original ID; conflicting intent fails closed.

## Rejected Transitions

- Overlapping physical asset allocations, out-of-term work assignments, or non-owner resource management.
- Replay requests carrying the same idempotency key with different intent.
- Modifying/closing a budget with active funding, publishing a document against a stale head revision, or exceeding license seat bounds.
- Allowing non-linked accounts to mutate another worker's attendance duty, or leaking GPS coordinates into history/chat projections.
- Trusting client permissions or exposing member/worker rosters in public repository summaries.

## Verification

- `tests/oracles/operations.test.ts`, `tests/oracles/attendance.test.ts`, `tests/oracles/resources.test.ts`
- `tests/integration/operations.test.ts`, `tests/integration/attendance.test.ts`, `tests/integration/resources.test.ts`
- `tests/e2e/operations.spec.ts`, `tests/e2e/attendance.spec.ts`
- Run `pnpm test`, `pnpm firebase:exec 'pnpm test:integration'`, and `pnpm test:e2e`
