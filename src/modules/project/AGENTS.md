# Context: Project (`src/modules/project`)

## Registry

- **Purpose**: Own cross-repository numbered planning projects, custom fields, iterations and tracked items
- **Owns**: `project`, `project-item`, `project-field`
- **Decides**: `project`, `project-field`
- **Consumes**: `organization/access.ports`, `issues/issue-access.ports`, `collaboration/repository-access.ports`, `identity/directory.ports`
- **Publishes**: none

## Data Ownership

- `projects` — project aggregates keyed by `${ownerKind}:${ownerId}:${number}`
- `projectItems` — tracked `draft` and `issue` items keyed by UUID v4 `id` (with typed `fieldValues`)
- `projectFields` — project-scoped custom field definitions (`text`, `number`, `date`, `single_select`, `iteration`) keyed by UUID v4 `id`

## Vocabulary & Invariants

- Each owner scope (`personal` account or `organization`) owns a monotonic project sequence (`#1, #2, #3`) allocated inside the transaction via `platform/execution/sequence.contract` (`owner:${ownerKind}:${ownerId}:project`); numbers are never reused.
- Personal projects require `ownerId === actor`; organization projects require active organization membership via `organization/access.ports`.
- Tracked items have status `todo`, `in_progress`, or `done` and are either `draft` items or `issue` items linking a repository issue.
- Custom fields (`<= 20` per project) enforce unique names per project, typed item values, whitelisted `single_select` option IDs (`<= 30`), and non-overlapping `iteration` intervals `[startDate, startDate + durationDays)` (`<= 50`).
- **Dual authorization**: Linking or viewing an `issue` item rechecks live issue read access via `issues/issue-access.ports` for the current actor. Unauthorized viewers receive a redacted placeholder (`redacted: true`, `issueRef: null`, `fieldValues: {}`) so private repository issues never leak.

## Rejected Transitions

- Accessing another user's personal project or an organization project without active organization membership.
- Linking a repository issue that the actor cannot read via `issues/issue-access.ports`.
- Exposing unredacted issue titles, states, field values, or references to a viewer lacking read access to the linked repository.
- Creating duplicate field names, overlapping iteration cycles, or setting item field values that fail field type/option validation.
- Invalid item status transitions or bypassing `platform/execution/sequence.contract`.

## Verification

- `tests/oracles/projects.test.ts`
- Run `pnpm test`

## Domain reference

- **擁有事實與集合**：`projects`（鍵 `ownerKind + ':' + ownerId + ':' + number`）、`projectItems`。消費：`organization/access.ports`、`issues/issue-access.ports`。
- **核心規則與交易**：
  - 擁有擁有者範圍（個人或組織）的單調遞增編號規劃專案（`#1, #2, #3`）與追蹤項目（`draft` 草稿或 `issue` 關聯議題，狀態 `todo` / `in_progress` / `done`）；編號經 `platform/execution/sequence.contract` 交易分配（scope `owner:<kind>:<ownerId>:project`），永不重用。
  - 個人專案限本人存取；組織專案透過 `organization/access.ports` 驗證有效組織成員資格。
  - **雙重授權防洩漏**：關聯儲存庫議題於加入及檢視時，均透過 `issues/issue-access.ports` 以當前行為人即時重驗該儲存庫讀權；若檢視者無權讀取該儲存庫，項目內容強制遮罩（`redacted: true`）且不洩漏標題或參照。
- **驗證**：`tests/oracles/projects.test.ts`。
