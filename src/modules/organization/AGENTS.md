# Context: Organization (`src/contexts/organization`)

## Registry

- **Purpose**: Govern organizations and invitations
- **Owns**: `organization`, `membership`, `invitation`, `team`, `team-membership`
- **Decides**: `govern`, `team`
- **Consumes**: none
- **Publishes**: `organization/access.ports` (`application/organization-access.ports.ts`)

## Data Ownership

- `organizations` — organization records keyed by immutable lowercase login slug
- `handles` — shared unique slug/handle reservation namespace (also used by `identity`)
- `memberships` — organization memberships keyed by `(org, accountId)` with `membershipRevision`
- `invitations` — latest invitation per `(org, accountId)` (7-day expiry)
- `organizations/{org}/teams` — team nodes keyed by normalized team slug with single `parent` slug (`""` for root)
- `organizations/{org}/teamMemberships` — direct `member` / `maintainer` rows keyed by `(teamSlug, accountId)`

## Vocabulary & Invariants

- Immutable lowercase login identifies an organization; creation atomically writes the first `owner`.
- Composition supplies active account checks inside the same Firestore transaction.
- Every join issues a new `membershipRevision`; role changes preserve the existing revision.
- `Enterprise` and `Collaboration` verify uninterrupted membership exclusively via `organization/access.ports`, never direct collection reads.
- Team membership propagates upward to ancestors (direct role takes precedence), while `maintainer` authority never inherits.
- Owners retain administrative rights over all teams, so empty teams and maintainer-less teams are valid.
- Removing an organization member atomically clears all of their direct `teamMemberships` in that organization; rejoining does not restore them.

## Rejected Transitions

- Non-owners inviting, revoking invitations, changing roles, managing team hierarchy, or appointing/removing maintainers.
- Demoting or removing the last remaining `owner`.
- Foreign, stale, or expired invitation acceptance; restoring removed membership by replaying an old invitation.
- Team cycles (self-parent or indirect ancestor loop), nonexistent parent, or deleting a team with child teams or direct members.
- Adding non-members to a team or allowing maintainers to manage other teams or maintainers.

## Verification

- `tests/oracles/organization.test.ts`, `tests/oracles/team.test.ts`
- `tests/integration/governance.test.ts`, `tests/integration/team.test.ts`
- `tests/e2e/identity.spec.ts`
- Run `pnpm test` and `pnpm firebase:exec 'pnpm test:integration'`
