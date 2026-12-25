# Context: Collaboration (`src/modules/collaboration`)

## Registry

- **Purpose**: Own repository visibility and explicit access
- **Owns**: `repository`, `collaborator`, `team-repository-grant`
- **Decides**: `repository`
- **Consumes**: `organization/access.ports`, `enterprise/scope.ports`, `identity/directory.ports`
- **Publishes**: `collaboration/repository-access.ports` (`ports/collaboration-repository-access.ports.ts`)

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

## Domain reference

- **擁有事實與集合**：`repositories`、`repositoryGrants`。消費：`organization/access.ports`、`enterprise/scope.ports`；公開查詢契約：`collaboration/repository-access.ports`。
- **核心規則與交易**：
  - 禁止使用客戶端提供的角色。`(ownerKind, ownerId, normalizedName)` 組成唯一鍵；建立時簽發 UUID `RepositoryId`。
  - 新儲存庫預設 `private`；個人儲存庫僅能為 `private`。個人本人及當前組織 Owner 管理其所屬儲存庫。外部協作者由組織儲存庫直接授權且當下非組織成員即時推導，不另建重複身分記錄。
  - 每個對象每庫一筆授權；直接帳號、同組織有效團隊（含父團隊繼承，維護者無額外管理權）、與綁定目的組織歸屬版本的企業團隊授權合併取最高等級。`internal` 僅在儲存庫記錄的歸屬版本與現行版本一致時，賦予同企業組織成員讀取權。
  - 移除組織成員或刪除團隊前先讀取該組織相關授權，治理命令成功後於同筆交易撤銷；重新加入或重建同名團隊不恢復舊授權。跨組織與個人儲存庫授權保留。
- **驗證**：`tests/oracles/repository.test.ts`、`tests/integration/repository.test.ts`、`tests/e2e/repository.spec.ts`。
