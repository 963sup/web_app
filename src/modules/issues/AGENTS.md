# Context: Issues (`src/modules/issues`)

## Registry

- **Purpose**: Own repository-scoped numbered issues, milestones, assignees, sub-issues, dependencies and comments
- **Owns**: `issue`, `issue-comment`, `milestone`, `issue-relation`
- **Decides**: `issue`, `milestone`, `issue-relation`
- **Consumes**: `collaboration/repository-access.ports`, `identity/directory.ports`
- **Publishes**: `issues/issue-access.ports` (`ports/issues-issue-access.ports.ts`), `issues/issue-activity.events` (`domain/issues-issue-activity.events.ts`)

## Data Ownership

- `issues` — issue aggregates keyed by `${repositoryId}_${number}`
- `issueComments` — immutable comment records keyed by UUID v4 `id`
- `milestones` — repository milestone aggregates
- `issueSublinks` — parent/child sub-issue links
- `issueDependencies` — blocking/blocked-by issue dependency edges

## Vocabulary & Invariants

- Each repository owns a monotonic issue sequence (`#1, #2, #3`) allocated inside the transaction via `platform/execution/sequence.contract` (`repo:${repositoryId}:issue`); numbers are never reused.
- Every read and write authorizes through `collaboration/repository-access.ports` inside the same transaction.
- Any actor with repository read access may list, view, and comment; creating, editing, and changing state (`open` / `closed` with reason `completed` / `not_planned`) require `write` or `admin` permission.
- Title is 1–200 chars, body is up to 8,000 chars, and labels are deduplicated canonical slugs (max 10).
- `issues/issue-access.ports` exposes authorized issue lookups to `project` so private repository issues never leak.

## Rejected Transitions

- Authorizing without `collaboration/repository-access.ports` in the current transaction.
- Creating, editing, or transitioning issue state with read-only repository permission.
- Reusing issue numbers or bypassing `platform/execution/sequence.contract` (never import `*.port.ts` from a context).
- Empty/oversized titles, oversized bodies, or more than 10 labels.

## Verification

- `tests/oracles/issues.test.ts`
- Run `pnpm test`

## Domain reference

- **擁有事實與集合**：`issues`（鍵 `repositoryId + '_' + number`）、`issueComments`。消費：`collaboration/repository-access.ports`；公開查詢契約：`issues/issue-access.ports`。
- **核心規則與交易**：
  - 擁有儲存庫範圍的單調遞增編號議題（`#1, #2, #3`）與留言；編號經 `platform/execution/sequence.contract` 交易分配（scope `repo:<repositoryId>:issue`），永不重用。
  - 所有讀寫皆於同一交易透過 `collaboration/repository-access.ports` 授權：具讀取權即可列表、檢視與留言；建立、編輯與變更狀態（`open` / `closed`，原因 `completed` / `not_planned`）需寫入或管理權。
  - 標題 1–200 字元、正文上限 8,000 字元、正規化標籤至多 10 個。
- **驗證**：`tests/oracles/issues.test.ts`。
