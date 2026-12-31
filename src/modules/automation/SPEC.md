# Repository Actions 規格 v5｜Clean Break 架構

本文定義重構後的 Repository Actions 契約。核心採 **四個正交聚合（Workflow / Grant / TriggerReceipt / Run）**、**靜態 Trigger/Action 註冊**、**三態錯誤模型（`retryable` / `terminal` / `uncertain`）** 與 **GitHub Actions 語意平替（`run_number`、人工對帳、失敗重跑、不可變版本歷史）**。舊版內嵌 `approval`、`version` 以及缺乏 `number` / `rerunOf` 的 Run 格式直接拒絕，不保留相容分支。

## 1. 範圍與責任邊界

每個 Workflow 屬於一個固定 ID 的 Repository。`automation` 只負責「何時觸發、用哪一版跑、誰授權跑、跑到哪一步」；業務事實、權限上限與業務去重鍵由原業務模組擁有。

- `organization` / `enterprise`：組織角色、團隊與適用政策。
- `collaboration`：Ownership、封存、協作者資格、ownership scope 與 Repository 有效權限。
- `automation`：Workflow、不可變 `WorkflowRevision`、獨立 `Grant`、`TriggerReceipt`、`Run`（含遞增 `number`、`rerunOf`、持久化 `steps[]` 與 `attempt`）與靜態註冊表契約。
- `issues`：Milestone、Issue、編號、追蹤關聯去重及 Assignees 資格。
- `platform` / `interfaces`：Outbox、稽核、交易組裝與靜態 `TriggerSpec` / `ActionSpec` 注入。

## 2. 四個正交聚合

| 聚合                    | 集合路徑（位於 `repositoryActions/{repositoryId}` 下） | 職責                                                                                                                                                                                                                                                       |
| ----------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Workflow + Revision** | `workflows/{workflowId}`、`versions/{revision}`        | `Workflow` 只保存 `id`、`enabled`、`revision`、`generation`、`activeGrantId` 與目前 `definition`（不可變 `WorkflowRevision`）。                                                                                                                            |
| **Grant**               | `grants/{grantId}`                                     | 獨立背景授權聚合：`id`、`workflowId`、`revision`、`scope`、`grantedBy`、`permissions`、`status`（`active` / `revoked`）、`createdAt`、`revokedAt`、`revokedBy`。                                                                                           |
| **TriggerReceipt**      | `events/{receiptKey}`                                  | 通用去重收據：`{kind}:{triggerKey}:{workflowId}` 對應唯一 `runId`（`manual` 用 `requestId`、`milestone.closed` 用 `eventId`）。                                                                                                                            |
| **Run**                 | `runs/{runId}`、`meta/runCounter`                      | 執行帳本：釘住遞增 `number`（`#1, #2, ...`）、`workflowId`、`rerunOf`、不可變 `revision` 快照、`generation`、`actor`、`preview`、`attempt`、可選 `event`（含 `grantId`、`grantedBy`、`scope`）、狀態、結論、`errorKind`、`result` 與真實持久化 `steps[]`。 |

## 3. 生命週期與狀態轉換

### 3.1 管理交易

| 操作           | 前提與效果                                                                                                                                                  | `revision`   | `generation` | `Grant` / `activeGrantId`                                        |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ------------ | ---------------------------------------------------------------- |
| Create         | 驗證定義，建立 Enabled 流程，不啟動 Run                                                                                                                     | 1            | 1            | `null`                                                           |
| Edit（有變更） | 發布不可變新版，保留 `enabled`                                                                                                                              | +1           | +1           | 舊 Grant 設為 `revoked`，`activeGrantId` 清為 `null`             |
| Disable        | Enabled → Disabled，阻止新受理                                                                                                                              | 不變         | +1           | **保留 active**                                                  |
| Enable         | Disabled → Enabled，不補跑                                                                                                                                  | 不變         | +1           | **保留現況**                                                     |
| Approve        | 已啟用、有事件觸發、具批准權且非同人同範圍重複批准                                                                                                          | 不變         | +1           | 若有舊 Grant 先撤銷；新建全新 UUID `Grant`，指向 `activeGrantId` |
| Revoke         | 具批准/撤銷權，停用時亦可撤銷                                                                                                                               | 不變         | +1           | 將目前 Grant 設為 `revoked`，`activeGrantId` 清為 `null`         |
| Reconcile      | 具 Write 權且目標 Run 為 `needs_reconciliation`；將其收斂為 `completed/success` 或 `completed/failure` 並寫入稽核                                           | 不變         | 不變         | 不變                                                             |
| Re-run         | 具 Write 權且來源 Run 為 `completed/failure`；以新 `number`、`attempt + 1`、`rerunOf` 釘住來源不可變 `revision`，改由當前操作者手動執行（絕不沿用舊 Grant） | 釘住來源快照 | 釘住來源快照 | 不沿用                                                           |
| 無有效變更     | 同定義編輯、同啟停狀態、無可撤銷 Grant、同人同範圍同版本重複批准                                                                                            | 不變         | 不變         | 不變                                                             |

### 3.2 Run、Step 與三態錯誤

| `RunStatus`            | 條件                                                | 結果                                                                                      |
| ---------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `queued`               | 首次通過受理並建立 `TriggerReceipt`                 | 等待推進                                                                                  |
| `in_progress`          | `start` 階段開始執行 `inspect`                      | 步驟狀態寫入 `steps[]`                                                                    |
| `needs_reconciliation` | 發生 `uncertain` 錯誤（回應遺失、無法確認副作用）   | `conclusion: null`、`errorKind: 'uncertain'`，**禁止直接重試**，須經 `reconcile` 人工收尾 |
| `completed`            | 檢查/寫入完成、人工對帳收尾，或遇到 `terminal` 錯誤 | `conclusion: 'success' \| 'failure'`，保留 `steps[]` 與安全原因                           |

不變量：

- `rerunOf === null` 時 `attempt` MUST 為 `1`；`rerunOf !== null` 時 `attempt >= 2` 且 `rerunOf !== id`。
- `number` MUST 為大於等於 `1` 的安全整數，於 repo 範圍交易遞增。

錯誤分類契約：

1. **`retryable`**：暫時性衝突、逾時或連線中斷 → 拋回呼叫端/Outbox 重試，**不標記為失敗**。
2. **`terminal`**：無權、封存、Grant 失效、目標無效、負責人失格 → 終結為 `completed / failure`。
3. **`uncertain`**：副作用結果未確認 → 寫入 `needs_reconciliation`，必須先對帳。

## 4. 查詢與 UI 投影

- `listWorkflowsView` 使用記憶體快取去除重複 `display(id)` 呼叫，並限制單次讀取 `runs` 上限（預設 50）；前端達上限時須明確提示搜尋與篩選僅作用於最近 50 筆。
- `listWorkflowRevisions` 採按需載入，唯讀投影不可變 `versions/{rev}` 歷史。
- 對前端**永不輸出 `grantId`、`scope` 或內部 `generation` 授權判斷細節**；畫面不展示原始 `event.id` UUID，僅呈現人話狀態、授權批准者、可點擊的 `rerunOf`／里程碑／對帳查核連結，以及 `canResume`、`canRerun` 與 `canReconcile`。
- 進行中（`queued` / `in_progress`）的執行詳情頁每 4 秒自動輪詢直到收斂；事件觸發的失敗紀錄重跑前須明確提示改由操作者本人手動執行且不沿用原 Grant。
- Summary 直接呈現 `run.steps[]` 持久化摘要、總耗時與各步驟耗時，不於 UI 重複維護狀態文案對照表。
- Runs 列表顯示 `#number`、耗時與 `第 N 次嘗試`，支援依狀態/觸發類型篩選及關鍵字搜尋；所有無效或失敗頁面皆須提供「返回」或「重試」出口。

## 5. 驗收條件（L01～L12）

| 編號 | 主驗                | 驗證重點                                                                                                                                                                                       |
| ---- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L01  | Oracle              | 建立 → 批准 → 停用 → 啟用：`revision` 維持 1、`generation` 依序 1→2→3→4、Grant 保持同 UUID 且 `active`；有效編輯發布 `revision` 2 並撤銷舊 Grant。                                             |
| L02  | Oracle + Automation | 無變更編輯、集合順序調整、重複啟停或同人重複批准均不升版、不換 Grant；併發管理寫入僅一筆提交。                                                                                                 |
| L03  | Oracle              | 受理 → 停用 → 恢復：已受理的手動與事件 Run 照常完成；停用期間拒絕新 Run。                                                                                                                      |
| L04  | Oracle              | 手動受理 → 改版 → 完成：沿用原不可變 `revision` 快照；舊版新確認必須重做。                                                                                                                     |
| L05  | Oracle              | 事件受理 → 撤銷/改版 → 同人重批：重批產生新 Grant UUID，舊 Run 因原 Grant 已 `revoked` 與 `activeGrantId` 不符而失敗、零業務寫入。                                                             |
| L06  | Roles               | Ownership 轉移後 `approvalStatus` 為 `needs_reapproval`，原 Grant 不得寫入（轉回原 Owner 亦同）。                                                                                              |
| L07  | Roles + Automation  | 撤權、政策封鎖或封存後，受影響 Run 失敗且零新單、指派或通知。                                                                                                                                  |
| L08  | Oracle              | 事件匹配 → 停用 → 啟用 → 首次投遞：記錄略過且無 Run，不補跑。                                                                                                                                  |
| L09  | Oracle + Automation | 已完成重送僅返回原結果；衝突請求、損壞收據、缺失 Run 皆拒絕。                                                                                                                                  |
| L10  | Oracle + Automation | `retryable` 維持進行中可重試；`uncertain` 進入 `needs_reconciliation` 並阻擋盲目重跑；寫入結果與 `steps[]` 原子提交。                                                                          |
| L11  | Oracle              | `needs_reconciliation` 僅能透過受權 `reconcile` 收斂為 `confirm_success` 或 `confirm_failure`；對非待對帳 Run 或無寫入權者拒絕；完成後不可再對帳。                                             |
| L12  | Oracle              | 僅 `completed/failure` 可透過 `rerun` 產生新 Run（新 `number`、`attempt + 1`、`rerunOf` 指向原 Run、釘住原 `revision`、不沿用舊 Grant）；`versions` 歷史按降冪回傳且不外洩 `grantId`/`scope`。 |

## [七層功能分配](../../../ARCHITECTURE.md#seven-scopes)

庫內 Actions 使用當前庫權與獨立工作流程授權。庫移轉後舊授權須重新核准。未來企業政策或組織總覽不構成執行授權。

## 重跑與對帳 · 驗收界線

Grant 從 active 轉 revoked，重新授予另建紀錄。Run 使用 queued、in_progress、needs_reconciliation、completed，步驟的 uncertain 不等於失敗。

[設計取捨](DESIGN.md)

## 操作介面

版本歷史按需展開，讀取失敗可重試。執行紀錄保留流程、狀態、觸發來源與文字篩選。
