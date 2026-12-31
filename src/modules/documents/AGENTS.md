# Context: Documents (`src/modules/documents`)

## Purpose
Own organization-scoped versioned documents, immutable revision snapshots, and optimistic concurrency control. Detailed design: `src/modules/documents/SPEC.md`.

## Owns
- Concepts: `document`, `document-revision`.
- Collections: `documents`, `documentRevisions` (sole writer: `adapters/documents-document.outbound.ts`).

## Decides
- `document` — document creation (`v1`), immutable revision appends, and expected-version concurrency checks (`application/documents-document.commands.ts`).

## Consumes
- `organization/access.ports`
- `identity/directory.ports`

## Invariants
- Every document belongs solely to one normalized `organizationId` (immutable after creation).
- `currentVersion` and revision `version` are monotonic positive safe integers (`1, 2, 3...`).
- Revision document IDs equal `<documentId>_<version>` and are written strictly via create-only operations.
- Each revision immutably snapshots both `title` and `content` along with `authorAccountId` and `createdAt`.
- Creating a document atomically creates both the `Document` pointer (`v1`) and its initial `DocumentRevision` (`v1`).
- Updating a document requires `expectedVersion === currentVersion` inside the write transaction; mismatches return `{ kind: 'conflict', currentVersion }` with zero writes.

## Rejected Transitions
- Creating or updating a document as a non-owner, inactive account, or across organizations.
- Reading documents or historical revisions without active membership in the owning organization.
- Overwriting any existing revision, creating duplicate version numbers, or updating with an invalid/stale timestamp (`at < updatedAt`).
- Treating documents as authoritative records for `finance`, `attendance`, `compensation`, or `payroll`.

## Failure Semantics
- Corrupted snapshots, key mismatches, cross-organization revision mismatches, or missing `currentVersion` revisions fail closed with explicit errors.
- Concurrent updates against the same `expectedVersion` serialize inside Firestore transactions: at most one succeeds and the loser observes a conflict without overwriting history.

## Verification
- Unit: `tests/unit/documents.test.ts`
- Contracts: `tests/contracts/architecture.test.mjs`, `tests/contracts/documents.test.ts`
- Integration: `tests/integration/documents.test.ts`
- Commands: `bun run test`, `node --test tests/contracts/*.test.mjs`
