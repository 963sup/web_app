# Compensation Module Specification

Migrated from the retired `operations` module. Normative keywords follow BCP 14 (RFC 2119 / RFC 8174).

## Scope

- Owns `JobGrade`, `SalaryBand`, `SalaryBandVersion`, and `Compensation`.
- Exposes read-only `compensation/rate.ports` (`CompensationRatePort`) for `payroll`.
- Consumes `organization/access.ports` only. MUST NOT depend on `attendance`, `payroll`, or `finance`.

## Requirements

1. **Job Grades**: Each organization owns unique `code` values with safe integer `rank >= 1`.
2. **Salary Bands**: Hourly Contribution ranges MUST satisfy `0 <= minimum <= midpoint <= maximum`. Direct read/list compatibility via `salaryBandOperation` (`manageSalaryBand`) remains owner-only; direct mutation is rejected (`Use salary band approval`).
3. **Version Approval**: Salary band updates go through `SalaryBandVersion` proposals checking `baseVersionId` against current version on approval. Only an independent organization owner MAY approve or reject with a non-empty reason.
4. **Personal Compensation**: Proposals bind `(organizationId, accountId, membershipRevision, jobGradeId)`, require `rate` inside the active salary band, require `effectiveFrom >= at`, require approval by another owner before `effectiveFrom` elapses, and verify `band.versionId` has not changed since proposal.
5. **Rate Resolution**: `resolveForWindow` returns the single approved version matching `membershipRevision` with `effectiveFrom <= startAt`, or `null` if none applies or another approved version starts within `(startAt, endAt)`.
6. **Compatibility**: Preserve `operationsJobGrades`, `operationsSalaryBands`, `operationsSalaryBandVersions`, `operationsCompensations`, `salaryBandOperation`, and audit actions (`workforce.create-grade`, `workforce.propose-salary-band`, `workforce.decide-salary-band`, `workforce.propose-compensation`, `workforce.decide-compensation`).
