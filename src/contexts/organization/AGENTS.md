# Organization

Own organizations, memberships and invitations. Immutable login identifies an organization.
Create its first owner atomically. Only owners invite, revoke or change roles.
Reject the final owner loss and foreign, stale or expired acceptance. Never restore removed
membership on replay. Composition supplies active accounts inside the same transaction.
Verify tests/oracles/organization.test.ts and tests/integration/governance.test.ts.
