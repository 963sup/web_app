# Context: Enterprise (`src/contexts/enterprise`)

## Registry

- **Purpose**: Own enterprise affiliation and cross-organization teams
- **Owns**: `enterprise`, `affiliation`, `enterprise-team`
- **Decides**: `enterprise`
- **Consumes**: `organization/access.ports`
- **Publishes**: `enterprise/scope.ports` (`application/enterprise-scope.ports.ts`)

## Data Ownership

- `enterprises` — enterprise records keyed by immutable lowercase slug
- `affiliations` — affiliation state keyed by organization slug (at most one pending or active record per organization)
- `enterprises/{slug}/teams` — cross-organization enterprise teams
- `enterprises/{slug}/seats` — enterprise team seat assignments bound to source organization `affiliationRevision` and `membershipRevision`

## Vocabulary & Invariants

- An organization owner requests affiliation; an enterprise owner approves the exact pending revision (rechecking both roles in the same transaction).
- Either the organization owner or the enterprise owner may cancel a pending request or withdraw an active affiliation revision.
- Enterprise team seats require uninterrupted source organization membership and affiliation; mismatched revisions become logically invalid without background cleanup.
- Publish `enterprise/scope.ports` only; `collaboration` owns all repository visibility and grant decisions.

## Rejected Transitions

- Creating more than one pending or active affiliation for the same organization.
- Approving a stale or mismatched affiliation revision, or approving without rechecking both owner roles.
- Granting enterprise owners implicit organization owner or repository access rights.
- Preserving seat authorization after source membership departure or affiliation withdrawal/re-affiliation.

## Verification

- `tests/oracles/enterprise.test.ts`
- `tests/integration/enterprise.test.ts`
- `tests/e2e/repository.spec.ts`
- Run `pnpm test` and `pnpm firebase:exec 'pnpm test:integration'`
