# Context: Enterprise (`src/modules/enterprise`)

## Purpose
Own enterprise ownership, organization affiliations, and cross-organization enterprise teams/seats.

## Owns
- Concepts: `enterprise`, `affiliation`, `enterprise-team`.
- `enterprises` — keyed by immutable lowercase slug.
- `affiliations` — keyed by organization slug (at most one pending or active record per organization).
- `enterprises/{slug}/teams` — cross-organization enterprise teams.
- `enterprises/{slug}/seats` — seats bound to source organization `affiliationRevision` and `membershipRevision`.
- **Publishes**: `enterprise/scope.ports`.

## Decides
- `enterprise` — co-owner management, affiliation approval/withdrawal, and enterprise team seat eligibility.

## Consumes
- `organization/access.ports`
- `identity/directory.ports`

## Invariants
- Each enterprise maintains at least one owner; duplicate owner additions are rejected.
- An organization owner requests affiliation; an enterprise owner approves the exact pending revision (rechecking both roles in the same transaction).
- Either the organization owner or enterprise owner may cancel a pending request or withdraw an active affiliation revision.
- Enterprise team seats require uninterrupted source organization membership and affiliation revisions; legacy revisionless seats retain their original marker, while rejoining acquires a new revision.
- `collaboration` owns all repository visibility and grant decisions.

- [Workforce draft](../workforce/SPEC.md) requires explicit enterprise eligibility before assigning positions. Affiliation alone never confers a position or a grant.

## Rejected Transitions
- Creating more than one pending or active affiliation for the same organization.
- Approving a stale/mismatched affiliation revision or skipping either owner role recheck.
- Granting enterprise owners implicit organization owner or repository access rights.
- Preserving seat authorization after source membership departure or affiliation withdrawal/re-affiliation.

## Failure Semantics
- Mismatched `affiliationRevision` or `membershipRevision` invalidates seat authorization logically immediately without relying on background cleanup.

## Verification
- `tests/oracles/enterprise.test.ts`
- `tests/integration/enterprise.test.ts`
- `tests/e2e/repository.spec.ts`
- `pnpm test` and `pnpm firebase:exec 'pnpm test:integration'`

集團薪酬範本僅供匯入，須由各組織獨立核准。參見[矩陣草案](../compensation/SPEC.md#salary-matrix)。

## [七層功能分配](../../../ARCHITECTURE.md#seven-scopes)

企業頁的庫清單是可見投影。跨組織團隊持有席位，Collaboration 驗證目的庫的授權。未來企業報表須另驗資料來源，企業 Owner 不因此獲得個人費率。
