# Organization

Own organizations, memberships and invitations. Immutable login identifies an organization.
Create its first owner atomically. Only owners invite, revoke or change roles.
Reject the final owner loss and foreign, stale or expired acceptance. Never restore removed
membership on replay. Composition supplies active accounts inside the same transaction.
Verify tests/oracles/organization.test.ts and tests/integration/governance.test.ts.

Team belongs to one organization. Store only direct assignments and a single parent.
Reject cycles, foreign membership and inherited administration. Owners manage structure
and maintainers. Direct maintainers manage ordinary members only. Remove assignments on
organization exit in the same transaction. Verify tests/{oracles,integration}/team.test.ts.

Issue a new membership revision on every join and preserve it on role changes.
Enterprise checks uninterrupted membership through access.query, never direct collection reads.
