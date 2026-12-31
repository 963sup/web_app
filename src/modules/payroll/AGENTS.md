# Context: Payroll (`src/modules/payroll`)

## Purpose
Own settlement proposals, integer hourly pay calculations, independent settlement approvals, and atomic payout results. Detailed design: `src/modules/payroll/SPEC.md`.

## Owns
- Concepts: `settlement`.
- Collections: `operationsSettlements` (sole writer: `adapters/payroll-settlement.outbound.ts`).

## Decides
- `settlement` — settlement proposal, independent Owner decision, and payout execution (`application/payroll-settlement.commands.ts`).

## Consumes
- `attendance/settlement-source.ports`
- `compensation/rate.ports`
- `finance/transfer.ports`

## Invariants
- A settlement derives solely from a completed attendance record and one approved compensation record matching `(organizationId, accountId, membershipRevision)` with `effectiveFrom <= clockInAt` and no rate change during `(clockInAt, clockOutAt)`.
- Pay amount equals `floor(durationMs * rate / 3600000)` computed with `BigInt` non-negative safe integers.
- One settlement exists per `attendanceId`, keyed by `attendanceId` in `operationsSettlements`.
- Settlement decisions require `decidedBy !== requestedBy`, a non-empty reason, and `decidedAt >= requestedAt`.
- Payout uses deterministic transaction id `settlement-${attendanceId}` and executes the `FinanceTransferPort` transfer and settlement save atomically inside the caller's Firestore transaction.

## Rejected Transitions
- Proposing settlement for incomplete attendance, missing compensation, mismatched membership revision, changing compensation during the attendance window, or an existing `attendanceId`.
- Self-approving a settlement (`decidedBy === requestedBy`) or deciding an already decided settlement.
- Paying an unapproved settlement, a zero-amount settlement, or a settlement whose deterministic `settlement-${attendanceId}` transaction already exists without matching payment metadata.

## Failure Semantics
- Corrupted settlement snapshots or mismatched amount/payment invariants fail closed on load.
- If `FinanceTransferPort.transfer` fails (for example, insufficient organization wallet balance), the Firestore transaction aborts and leaves neither wallet transfer nor settlement payment persisted.
- Repeated `pay` on an already paid settlement returns the recorded settlement without issuing a second transfer.

## Verification
- Unit: `tests/unit/settlement-flow.test.ts`, `tests/unit/compensation.test.ts`
- Contracts: `tests/contracts/architecture.test.mjs`, `tests/contracts/workspace.test.ts`
- E2E: `tests/e2e/workforce.spec.ts`
- Commands: `bun run test`, `node --test tests/contracts/*.test.mjs`
