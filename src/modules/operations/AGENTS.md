# Context: Operations (`src/modules/operations`)

## Purpose
Own contribution wallets/budgets, job grades, salary bands and version approvals, compensation, attendance with location policies, and settlements. Detailed design: `src/modules/operations/SPEC.md`.

## Owns
- Concepts: `wallet`, `transaction`, `salary-band`, `attendance`, `job-grade`, `compensation`, `settlement`.
- **Finance**: `operationsWallets` (`walletId = <kind>[:<encodedId>]` for `platform`/`enterprise`/`organization`/`account`), `operationsTransactions`.
- **Workforce**: `operationsJobGrades`, `operationsSalaryBands`, `operationsSalaryBandVersions`, `operationsCompensations`, `operationsAttendances`, `operationsActiveAttendances`, `operationsAttendanceLocationPolicies`, `operationsAttendanceLocationEvidence`, `operationsSettlements`.

## Decides
- Payroll commands coordinate grade, salary, compensation and settlement changes. Workforce queries only project authorized data. Attendance alone restores attendance snapshots.
- `issuance` — server-only Contribution issuance (`canIssueContribution` against `WEB_APP_CONTRIBUTION_ISSUER_ACCOUNT_ID`).
- `transfer` — wallet debits and budget allocations (`enterprise` → `enterprise-team`; `organization` → `team` or `repository`).
- `salary-band` — org-scoped job grades, band bounds, version proposal/approval, and direct owner `manageSalaryBand`.
- `attendance` — clock-in, repository transfer, clock-out, and location policy checks.
- `compensation` — membership-bound hourly rates within active salary bands.
- `settlement` — proposal, independent approval, and wallet payout.

## Consumes
- `organization/access.ports`

## Invariants
- Contribution is a single non-negative safe-integer minor-unit asset (positive for transfers/issuance); every debit checks available funds or open budget capacity.
- `JobGrade` has a unique code per org and non-negative rank; `SalaryBand` enforces `0 <= minimum <= midpoint <= maximum`.
- `SalaryBandVersion` approval (`approver !== proposer`, explicit decision reason) atomically updates `operationsSalaryBands` for `(organizationId, jobGradeId)`.
- `Compensation` binds `(organizationId, accountId, membershipRevision, jobGradeId)` with `minimum <= rate <= maximum`, `effectiveFrom`, independent Owner approval (`approver !== proposer`), and in-tx membership revision + active account verification.
- `Attendance` maintains one active record per account (`operationsActiveAttendances`) with contiguous repository segments (`clockIn` → `transferAttendance` → `clockOut`, bound to `membershipRevision`). Location policies support `unrestricted`, `location_required`, and `geofence_required` (`distance + accuracy <= radius`, `accuracy <= maxAccuracy`, sample age within `[-60s, +10s]`); evidence appends to `operationsAttendanceLocationEvidence`.
- `Settlement` derives from completed attendance and approved compensation active at the attendance timestamp (`propose` → independent Owner `decide` → `pay`); `pay` transfers Contribution from the organization wallet to the member wallet in the same transaction.

## Rejected Transitions
- Issuing from an unconfigured, suspended, or non-issuer account; overdrawing wallets or open budgets; debiting closed budgets.
- Invalid salary bands (`minimum > midpoint` or `midpoint > maximum`), self-approving salary band versions, compensation, or settlements (`approver === proposer`), or compensation outside active band bounds.
- Clocking in without active membership or repository write/admin access, transferring to the same repository, or violating location accuracy/geofence/sample-age limits.
- Settling incomplete attendance or paying an unapproved settlement.

## Failure Semantics
- `operationsTransactions` are immutable and replay-safe by `transactionId`.
- All approvals and payouts recheck mutable roles, balances, and membership revisions atomically inside the write transaction.

## Verification
- Unit: `tests/unit/wallet.test.ts`, `tests/unit/salary-band.test.ts`, `tests/unit/compensation.test.ts`, `tests/unit/settlement-flow.test.ts`, `tests/unit/attendance-location.test.ts`, `tests/unit/operations.test.ts`
- Oracles: `tests/oracles/budget.test.ts`, `tests/oracles/workforce.test.ts`
- Integration: `tests/integration/wallet.test.ts`, `tests/integration/attendance.test.ts`
- E2E: `tests/e2e/workforce.spec.ts`
- Commands: `pnpm test`, `pnpm firebase:exec 'pnpm test:integration'`, `pnpm test:e2e`
