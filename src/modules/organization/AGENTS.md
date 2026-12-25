# Context: Organization (`src/modules/organization`)

## Registry

- **Purpose**: Govern organizations and invitations
- **Owns**: `organization`, `membership`, `invitation`, `team`, `team-membership`
- **Decides**: `govern`, `team`
- **Consumes**: `identity/directory.ports`
- **Publishes**: `organization/access.ports` (`ports/organization-access.ports.ts`)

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

## Domain reference

- **擁有事實與集合**：`organizations`、`handles`（組織代號唯一預留）、`memberships`、`invitations`，以及組織文件下的 `teams` 與 `teamMemberships`。公開查詢契約：`organization/access.ports`。
- **成員與邀請**：
  - 不可變小寫代號識別組織。Composition 於同一交易解析 Session、查核 Identity 有效帳號並注入受邀者資格查詢。
  - 建立組織時原子寫入第一名 Owner；僅 Owner 可邀請、改角色與移除成員。
  - 角色變更僅在 Owner 數量變動時更新組織，拒絕最後一名 Owner 降級或退出；帳號停權不自動移轉所有權。
  - 成員與邀請皆以 `(org, accountId)` 為鍵，每組保留最新邀請（重送有效邀請沿用識別，重新邀請另發識別）。僅受邀者於 7 天內可接受或拒絕；重複接受不改寫角色；移出成員後重送舊邀請不恢復資格。每次加入簽發新成員資格版本（`membershipRevision`），變更角色保留原版本。清單每頁 25 筆。
- **組織內的團隊**：
  - `teams` 以正規化團隊代號為鍵，僅保存單一父代號（空字串為頂層）。Owner 建立或移動團隊時沿目的父鏈讀取，拒絕不存在父節點、自指與間接循環。刪除須確認無直屬子團隊且無直接成員。
  - `teamMemberships` 以 `(teamSlug, accountId)` 為鍵，僅存直接 `member` 或 `maintainer`。一般成員資格向祖先推導（直接角色優先），維護權不繼承且僅 Owner 可任免。移出組織時於同筆交易清除該帳號於此組織的所有直接團隊資格，重新加入不復原。直接名冊每頁 25 人。
- **驗證**：`tests/oracles/organization.test.ts`、`tests/oracles/team.test.ts`、`tests/integration/governance.test.ts`、`tests/integration/team.test.ts`、`tests/e2e/identity.spec.ts`。
