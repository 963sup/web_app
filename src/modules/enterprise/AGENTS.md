# Context: Enterprise (`src/modules/enterprise`)

## Registry

- **Purpose**: Own enterprise affiliation and cross-organization teams
- **Owns**: `enterprise`, `affiliation`, `enterprise-team`
- **Decides**: `enterprise`
- **Consumes**: `organization/access.ports`, `identity/directory.ports`
- **Publishes**: `enterprise/scope.ports` (`ports/enterprise-scope.ports.ts`)

## Data Ownership

- `enterprises` — enterprise records keyed by immutable lowercase slug
- `affiliations` — affiliation state keyed by organization slug (at most one pending or active record per organization)
- `enterprises/{slug}/teams` — cross-organization enterprise teams
- `enterprises/{slug}/seats` — enterprise team seat assignments bound to source organization `affiliationRevision` and `membershipRevision`

## Vocabulary & Invariants

- An enterprise maintains one or more owners (`owners`); owners may add or remove co-owners while rejecting duplicates and preserving at least one owner.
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

## Domain reference

- **擁有事實與集合**：`enterprises`、`affiliations`、以及企業文件下的 `teams`、`seats`。消費：`organization/access.ports`；公開查詢契約：`enterprise/scope.ports`。
- **核心規則與交易**：
  - 以組織代號為歸屬文件鍵，每個組織至多一筆申請中或有效歸屬關係。組織 Owner 提出申請，企業 Owner 核准指定版本時重查申請者帳號與組織角色；任一方 Owner 可撤回或解除關係。
  - 企業 Owner 管理企業團隊，不自動成為組織 Owner 或取得任何儲存庫權限。
  - 企業團隊成員綁定來源組織的歸屬版本與成員資格版本，任一失效即停止授權（採邏輯失效，無背景清除）。既有無版本成員沿用原始標記，重新加入取得新版本。
- **驗證**：`tests/oracles/enterprise.test.ts`、`tests/integration/enterprise.test.ts`、`tests/e2e/repository.spec.ts`。
