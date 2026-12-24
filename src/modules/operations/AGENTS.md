# Operations

## Registry

- Purpose: Own contribution assets, salary bands, attendance and operational documents.
- Owns: wallet, transaction, salary-band, attendance, document, job-grade, compensation, settlement.
- Decides: issuance, transfer, salary-band, attendance, document, compensation, settlement.
- Consumes: organization/access.ports.

## Data Ownership

Finance, Workforce and Information are logical areas in one context. See SPEC.md. Wallet persistence owns operationsWallets and operationsTransactions. The approved target model limits Wallet ownership to Platform, Enterprise, Organization and Account; Team, EnterpriseTeam and Repository are budget allocation targets. Budgets are embedded in the source Wallet aggregate and persisted atomically with it. Allocation and spending require injected actor-bound authorization; no public budget entry is exposed. Retired wallet kinds and old snapshots are rejected. See SPEC.md. Salary bands own operationsSalaryBands; active organization owners may query current bands; changes require independent owner approval through workforce operations. Versions are stored in operationsSalaryBandVersions. Job grades, compensation and settlements own operationsJobGrades, operationsCompensations and operationsSettlements. Settlement payment is exposed through workforce operations; general wallet funding is not exposed. Document owns operationsDocuments and operationsDocumentRevisions; immutable revisions and current pointer commit atomically. No public Document entry until actual scope and actor authorization are confirmed.

## Vocabulary & Invariants

Follow SPEC.md. Reuse existing account, organization, enterprise and repository identities. Domain transitions are pure; Wallet operations enforce unique owner keys, replay protection and atomic persistence through Firestore transactions. Issuance uses the verified active Account and server-only WEB_APP_CONTRIBUTION_ISSUER_ACCOUNT_ID, recording the actor atomically. Other wallet operations still require actual actor-bound authorization and owner eligibility before exposure. Attendance uses operationsAttendances and operationsActiveAttendances with atomic account-wide uniqueness; the authenticated workforce entry verifies membership and repository write access for clock-in and transfer. First authorized issuance initializes the Platform Wallet atomically if absent.

## Rejected Transitions

Reject non-platform issuance destinations, invalid amounts, overdrafts, overlapping attendance segments, stale document revisions and invalid salary ranges. Do not expose unimplemented authorization or persistence as working functionality.

## Verification

Run pnpm check:architecture and pnpm check. Exercise domain counterexamples in tests/unit/operations.test.ts.

Attendance location policies are repository-scoped and owner-managed. Unconfigured repositories are unrestricted; configured location-required or geofence-required events require fresh device evidence and server-side accuracy/distance validation. Evidence and attendance transitions commit atomically. No continuous tracking; coordinates are not exposed in ordinary workforce views.
