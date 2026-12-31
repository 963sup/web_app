# Context

## Purpose
Own salary bands, salary band version proposals, and approved member compensation rates.

## Owns
- Own operationsSalaryBands, operationsSalaryBandVersions and operationsCompensations.
- `presentation/compensation-panel.components.tsx` and `presentation/compensation-salary-table.components.tsx`.

## Decides
- `salary-band` (`application/compensation-salary-band.commands.ts`, `application/compensation-salary-band-version.services.ts`).
- `compensation` (`application/compensation-compensation.commands.ts`, `application/compensation-record.services.ts`).

## Consumes
- `organization/access.ports` — scope organization IDs and verify owner role and membership revisions.

## Invariants
- Match the effective primary assignment by organization and complete job code through workforce/job.ports. Verify eligibility on proposal and approval.
- Salary bands satisfy non-negative safe integers `minimum <= midpoint <= maximum`.
- Salary band version approval checks `baseVersionId` against current version to reject stale proposals and requires an independent owner (`decidedBy !== requestedBy`).
- Individual compensation proposals bind `membershipRevision`, validate `rate` within the active band `[minimum, maximum]`, require `effectiveFrom >= at`, reject approval after `effectiveFrom` elapsed, and recheck `band.versionId` on approval.
- Approved historical compensation records remain unaffected by later salary band updates.
- Use organization and job code as the unique salary band key.

## Rejected Transitions
- Direct writes through `manageSalaryBand` (`Use salary band approval`).
- Out-of-band rates, self-approval, stale salary band version approval, effective version conflicts, or inactive/mismatched member proposals.

## Failure Semantics
- Fail closed with explicit errors (`Denied`, `Invalid salary band`, `Stale salary band proposal`, `Stale compensation proposal`, `Effective date elapsed`, `Effective version conflict`, `Invalid compensation`, `Invalid approval decision`).

## Verification
- Unit tests: `tests/unit/salary-band.test.ts`, `tests/unit/compensation.test.ts`.
- Oracle tests: `tests/oracles/workforce.test.ts`.
- Architecture & collection ownership: `tests/contracts/architecture.test.mjs`.

See the [salary matrix](../compensation/SPEC.md#salary-matrix). Workforce owns job families and positions. Compensation reads workforce/job.ports and owns band and pay decisions.
