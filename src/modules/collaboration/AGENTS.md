# Context: Collaboration (`src/contexts/collaboration`)

## Registry

- **Purpose**: Own repository visibility and explicit access
- **Owns**: `repository`, `collaborator`, `team-repository-grant`
- **Decides**: `repository`
- **Consumes**: `organization/access.ports`, `enterprise/scope.ports`
- **Publishes**: `collaboration/repository-access.ports` (`application/collaboration-repository-access.ports.ts`)

## Data Ownership

- `repositories` — repository records keyed by `(ownerKind, ownerId, normalizedName)` with immutable UUID `RepositoryId` (`legacy:` fallback for pre-UUID records)
- `repositoryGrants` — explicit direct account, organization team, and enterprise team grants (one row per subject per repository)

## Vocabulary & Invariants

- Keep `ownerKind` (`personal` | `organization`) in every key; never confuse personal and organization namespaces.
- New repositories default to `private`; personal repositories are always `private`.
- Only personal owners or current organization owners administer repository visibility and grants.
- Outside collaborator status is derived live from non-membership in the owning organization; never persist derived roles or inherited grants.
- Effective permission combines direct grants, active organization teams (including parent team inheritance), active enterprise teams (bound to destination affiliation revision), and `internal` visibility (read-only, bound to affiliation revision) by highest privilege level.
- All authorization checks run inside the write transaction via `organization/access.ports` and `enterprise/scope.ports`.
- Removing an organization member or deleting a team revokes that organization's affected repository grants in the same transaction.

## Rejected Transitions

- Trusting client-supplied roles or cached projections for authorization.
- Setting a personal repository to `internal`.
- Granting write/admin rights via `internal` visibility, or giving team maintainers extra repository administration rights.
- Binding `internal` visibility or enterprise team grants to a reusable slug instead of the live destination affiliation revision.
- Restoring revoked grants upon rejoining an organization or recreating a same-named team.

## Verification

- `tests/oracles/repository.test.ts`
- `tests/integration/repository.test.ts`
- `tests/e2e/repository.spec.ts`
- Run `pnpm test` and `pnpm firebase:exec 'pnpm test:integration'`
