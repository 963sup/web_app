# Context: Organization (`src/modules/organization`)

## Purpose
Govern organizations, memberships, invitations, and hierarchical teams.

## Owns
- Concepts: `organization`, `membership`, `invitation`, `team`, `team-membership`.
- `organizations` — keyed by immutable lowercase login slug.
- `handles` — shared unique slug/handle reservation namespace (also used by `identity`).
- `memberships` — keyed by `(org, accountId)` with `membershipRevision`.
- `invitations` — latest invitation per `(org, accountId)` (7-day expiry).
- `organizations/{org}/teams` — keyed by normalized team slug with single `parent` slug (`""` for root).
- `organizations/{org}/teamMemberships` — direct `member` / `maintainer` rows keyed by `(teamSlug, accountId)`.
- **Publishes**: `organization/access.ports`.

## Decides
- `govern` — organization creation, owner/member roles, invitations, and member removal.
- `team` — hierarchy updates, deletion preconditions, and maintainer/member assignments.

## Consumes
- `identity/directory.ports`

## Invariants
- Creation atomically writes the first `owner`; active account checks execute inside the same Firestore transaction.
- Only owners invite, revoke invitations, change roles, remove members, manage team hierarchy, or appoint/remove maintainers; account suspension never auto-transfers ownership.
- Every join issues a new `membershipRevision`; role changes preserve the existing revision.
- Re-sending a valid invitation keeps its ID; re-inviting creates a new ID. Lists paginate at 25 items per page.
- Team membership propagates upward to ancestors (direct role wins), while `maintainer` authority never inherits.
- Owners retain admin rights over all teams (empty/maintainer-less teams are valid).
- `enterprise` and `collaboration` verify uninterrupted membership exclusively via `organization/access.ports`.

## Rejected Transitions
- Non-owners performing governance or team-hierarchy/maintainer actions; maintainers managing other teams or maintainers.
- Demoting or removing the last remaining `owner`.
- Accepting foreign, stale, or expired (`> 7 days`) invitations; restoring removed membership by replaying an old invitation.
- Team cycles (self-parent or indirect ancestor loop), nonexistent parents, or deleting a team with child teams or direct members.
- Adding non-members to a team.

## Failure Semantics
- Repeated acceptance of an already-accepted invitation never overwrites an existing role.
- Removing an organization member atomically clears all their direct `teamMemberships` in that organization; rejoining does not restore them.

## Verification
- `tests/oracles/organization.test.ts`, `tests/oracles/team.test.ts`
- `tests/integration/governance.test.ts`, `tests/integration/team.test.ts`
- `tests/e2e/identity.spec.ts`
- `pnpm test` and `pnpm firebase:exec 'pnpm test:integration'`
