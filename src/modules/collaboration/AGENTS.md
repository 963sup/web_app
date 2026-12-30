# Context: Collaboration (`src/modules/collaboration`)

## Purpose
Own repository visibility and explicit access grants across personal and organization namespaces.

## Owns
- Concepts: `repository`, `collaborator`, `team-repository-grant`.
- `repositories` — keyed by `(ownerKind, ownerId, normalizedName)` with immutable UUID `RepositoryId` (`legacy:` fallback for pre-UUID records).
- `repositoryGrants` — explicit direct account, organization team, and enterprise team grants (one row per subject per repository).
- **Publishes**: `collaboration/repository-access.ports`.

## Decides
- `repository` — visibility transitions, grant administration, and effective repository permission resolution.

## Consumes
- `organization/access.ports`
- `enterprise/scope.ports`
- `identity/directory.ports`

## Invariants
- Keep `ownerKind` (`personal` | `organization`) in every key to prevent namespace collision.
- New repositories default to `private`; personal repositories remain strictly `private`.
- Personal owners administer personal repositories. Organization owners and repository admins manage grants subject to organization and enterprise restrictions. Visibility changes require explicit delegation for non-owners.
- Outside collaborator status is derived live from non-membership in the owning organization (never persisted).
- Effective permissions combine capabilities from base permissions, all-repository roles, direct grants, active organization teams (including parent inheritance; maintainers gain no extra repository admin rights), active enterprise teams (bound to destination affiliation revision), and `internal` visibility (read-only, bound to affiliation revision).
- Authorization runs inside the write transaction via `organization/access.ports` and `enterprise/scope.ports`.

## Rejected Transitions
- Setting a personal repository to `internal`.
- Granting write/admin rights via `internal` visibility, or giving team maintainers extra repository admin rights.
- Binding `internal` visibility or enterprise team grants to a reusable slug instead of the live destination affiliation revision.
- Restoring revoked grants upon rejoining an organization or recreating a same-named team.

## Failure Semantics
- Removing an organization member or deleting a team pre-reads affected org grants and revokes them in the same transaction; cross-organization and personal grants remain untouched.

## Verification
- `tests/oracles/repository.test.ts`
- `tests/integration/repository.test.ts`
- `tests/e2e/repository.spec.ts`
- `pnpm test` and `pnpm firebase:exec 'pnpm test:integration'`
