# Operations

## Registry

- Purpose: Own contribution assets, salary bands, attendance and operational documents.
- Owns: wallet, transaction, salary-band, attendance, document.
- Decides: issuance, transfer, salary-band, attendance, document.
- Consumes: none at the pure-domain baseline. Register actual contracts when adding use cases.

## Data Ownership

Finance, Workforce and Information are logical areas in one context. See SPEC.md. Wallet persistence owns operationsWallets and operationsTransactions. No public entry points are implemented yet.

## Vocabulary & Invariants

Follow SPEC.md. Reuse existing account, organization, enterprise and repository identities. Domain transitions are pure; Wallet operations enforce unique owner keys, replay protection and atomic persistence through Firestore transactions. Issuance uses the verified active Account and server-only WEB_APP_CONTRIBUTION_ISSUER_ACCOUNT_ID, recording the actor atomically. Other wallet operations still require actual actor-bound authorization and owner eligibility before exposure. Attendance global uniqueness remains unimplemented.

## Rejected Transitions

Reject non-platform issuance destinations, invalid amounts, overdrafts, overlapping attendance segments, stale document revisions and invalid salary ranges. Do not expose unimplemented authorization or persistence as working functionality.

## Verification

Run pnpm check:architecture and pnpm check. Exercise domain counterexamples in tests/unit/operations.test.ts.
