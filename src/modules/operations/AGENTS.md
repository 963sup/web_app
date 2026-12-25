# Context: Operations (`src/modules/operations`)

## Registry

- **Purpose**: Own contribution assets, salary bands, attendance and operational documents
- **Owns**: `wallet`, `transaction`, `salary-band`, `attendance`, `document`, `job-grade`, `compensation`, `settlement`
- **Decides**: `issuance`, `transfer`, `salary-band`, `attendance`, `document`, `compensation`, `settlement`
- **Consumes**: `organization/access.ports`
- **Publishes**: none
- **Detailed spec**: `src/modules/operations/SPEC.md`

## Data Ownership

Top-level Firestore collections owned by `operations`:

- **Finance (Contribution & Wallets)**: `operationsWallets`, `operationsTransactions`
- **Workforce (Grades, Salary Bands, Compensation, Attendance, Settlement)**: `operationsJobGrades`, `operationsSalaryBands`, `operationsSalaryBandVersions`, `operationsCompensations`, `operationsAttendances`, `operationsActiveAttendances`, `operationsAttendanceLocationPolicies`, `operationsAttendanceLocationEvidence`, `operationsSettlements`
- **Information (Documents)**: `operationsDocuments`, `operationsDocumentRevisions`

## Vocabulary & Invariants

- Keep `domain/`, `ports/`, `application/`, `adapters/`, `presentation/`, and `infrastructure/` flat with `operations-` filename prefixes.
- **Contribution & Wallets**: Contribution is a single non-negative integer minor-unit asset (`Contribution`, positive for transfers/issuance). Wallet owners are `platform`, `enterprise`, `organization`, or `account` (`walletId = <kind>[:<encodedId>]`). Issuance (`issue`) is server-only and gated by `canIssueContribution` against `WEB_APP_CONTRIBUTION_ISSUER_ACCOUNT_ID`. Enterprise wallets allocate budgets to `enterprise-team`; organization wallets allocate budgets to `team` or `repository`. Every debit checks available funds or open budget remaining capacity; transactions are immutable and replay-safe by `transactionId`.
- **Job Grades & Salary Bands**: Organization-scoped `JobGrade` (unique code per org, non-negative rank) and `SalaryBand` (`0 <= minimum <= midpoint <= maximum`, all safe integer Contribution values). `SalaryBandVersion` enforces proposal and independent Owner approval (`approver !== proposer`, explicit decision reason); approval atomically updates `operationsSalaryBands` for that `(organizationId, jobGradeId)`. Direct `manageSalaryBand` command also exists and requires current organization Owner authority.
- **Compensation**: Binds `(organizationId, accountId, membershipRevision, jobGradeId)` with an hourly `rate` strictly within the active `SalaryBand` (`minimum <= rate <= maximum`) and `effectiveFrom`. Requires independent Owner approval (`approver !== proposer`) and verifies target membership revision and active account status inside the transaction.
- **Attendance & Location Policy**: Tracks active organization attendance per account (`operationsActiveAttendances`) with contiguous repository segments (`clockIn` → `transferAttendance` to a different repository → `clockOut`, binding `membershipRevision`). Per-repository location policies support `unrestricted`, `location_required`, and `geofence_required` (`distance + accuracy <= radius`, `accuracy <= maxAccuracy`, sample age within `[-60s, +10s]`); evidence is appended to `operationsAttendanceLocationEvidence`.
- **Settlement**: Derived from completed attendance and approved compensation active at the attendance timestamp (`propose` → independent Owner `decide` → `pay`). `pay` transfers the settled Contribution amount from the organization wallet to the member's account wallet inside the same transaction.
- **Document**: Organization- or repository-scoped `Document` with monotonically increasing immutable `Revision`s (`operationsDocumentRevisions`), optimistic `expected` version check, non-empty content, and archive lock.

## Rejected Transitions

- Issuing Contribution from an unconfigured, suspended, or non-issuer account; transferring or allocating more than available wallet or open budget balance; debiting a closed budget.
- Creating invalid salary bands (`minimum > midpoint` or `midpoint > maximum`), self-approving a salary band version, compensation, or settlement (`approver === proposer`), or proposing compensation outside the active salary band.
- Clocking in without active membership or repository write/admin access, transferring to the same repository, or submitting attendance outside configured location accuracy/geofence constraints.
- Settling incomplete attendance, paying an unapproved settlement, or revising an archived document or stale revision version.

## Verification

- Unit: `tests/unit/wallet.test.ts`, `tests/unit/salary-band.test.ts`, `tests/unit/compensation.test.ts`, `tests/unit/settlement-flow.test.ts`, `tests/unit/attendance-location.test.ts`, `tests/unit/operations.test.ts`
- Oracles: `tests/oracles/budget.test.ts`, `tests/oracles/workforce.test.ts`
- Integration: `tests/integration/wallet.test.ts`, `tests/integration/attendance.test.ts`, `tests/integration/document.test.ts`
- E2E: `tests/e2e/workforce.spec.ts`
- Run `pnpm test`, `pnpm firebase:exec 'pnpm test:integration'`, and `pnpm test:e2e`
