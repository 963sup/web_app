# Repository Actions 設計架構（Clean Break v5）

本文件說明從第一性原理出發的 `modules/automation` 設計決策。完整規格與驗收條件見 [SPEC.md](./SPEC.md)。

## 1. 核心定位

`automation` 不是通用 YAML / DAG 腳本引擎，而是一個**型別化、受授權、業務無關的規則與動作調度器**。

- **`automation` 只管**：何時觸發、使用哪一個不可變版本、誰授權背景執行、以及執行到哪一步。
- **業務模組永遠擁有**：領域事實、權限上限、寫入交易內重驗與業務去重鍵。

## 2. 模組結構與職責分離

```text
src/modules/automation/
├── domain/
│   ├── automation-grant.aggregates.ts        # 獨立 Grant 聚合與不變量
│   ├── automation-workflow.aggregates.ts     # ACTIONS_BOT_ID、Workflow、WorkflowRevision
│   ├── automation-run.aggregates.ts          # Run（含 number、rerunOf）、StepResult、TriggerReceipt、AutomationError
│   └── automation-workflow.repositories.ts   # WorkflowStore port（含 revisions、nextRunNumber）
├── application/
│   ├── automation-registry.services.ts       # 靜態 TriggerSpec / ActionSpec 註冊與 Step builders
│   ├── automation-workflow.queries.ts        # 查詢投影、display 快取、runs 分頁限制、revisions 按需載入
│   ├── automation-workflow.services.ts       # phase orchestration and public API
│   ├── automation-definition.services.ts     # publish and toggle
│   ├── automation-grant.services.ts          # approve and revoke
│   ├── automation-execution.services.ts      # phase contracts and failure classification
│   ├── automation-manual.services.ts         # dispatch and rerun
│   ├── automation-reconciliation.services.ts # reconcile uncertain commits
│   ├── automation-closure.services.ts        # event admission and delivery
│   ├── automation-workspace.dtos.ts          # ActionsView、readRevisionHistory schema
│   └── automation-api.dtos.ts                # Command endpoints（含 revisions / rerun / reconcile）
├── adapters/
│   └── automation-workflow.outbound.ts       # Firestore repositoryActions adapter（含 meta/runCounter）
└── presentation/
    └── automation-workflows.components.tsx   # ReconcilePanel / RunSummary / WorkflowForm / WorkflowDetail / Workflows
```

## 3. 與舊版設計的關鍵差異

1. **獨立 `Grant` 聚合取代內嵌 `approval` 與 `grant <= generation` 耦合**
   - `Workflow.activeGrantId` 指向獨立 `grants/{grantId}` 文件。
   - 停用 Workflow 不修改 Grant；撤銷或改版將舊 Grant 標記 `revoked`；重批永遠簽發全新 UUID。
2. **通用 `TriggerReceipt`（`events/{kind}:{key}:{workflowId}`）**
   - 手動（`manual:{requestId}:{workflowId}`）與事件（`milestone.closed:{eventId}:{workflowId}`）共用同一套去重語意。
3. **靜態 `TriggerSpec` / `ActionSpec` 註冊**
   - 組裝層採靜態明確注入，禁止動態載入外部腳本。
4. **可讀 `run_number`、持久化 `StepResult[]` 與耗時**
   - `Run.number` 於交易內遞增（`#1, #2, ...`），避免在清單與摘要中暴露原始 UUID。
   - `StepResult` 直接記錄真實狀態、時間戳、`errorKind` 與摘要，UI 單一來源渲染並計算總耗時與步驟耗時。
5. **三態錯誤分類與人工對帳閉環**
   - `retryable`：拋回呼叫端重試。
   - `terminal`：收斂為 `completed / failure`。
   - `uncertain`：轉入 `needs_reconciliation`，必須由具 Write 權限者透過 `reconcile` 顯式確認成功或失敗。
6. **失敗重跑（Re-run）與版本歷史**
   - `rerun` 僅允許重跑 `completed / failure` 的紀錄，釘住原不可變 `revision`、`attempt + 1`、`rerunOf` 指向來源，並由當前操作者重新執行（絕不沿用舊 Grant）。
   - `revisions` 按需讀取 `versions/{rev}` 歷史，避免列表頁產生多餘查詢。

## 4. 後續可擴充方向（不預先過度設計）

1. 新增第二個模板（例如 `schedule` 每日巡檢、未指派逾時提醒、出勤異常檢查）時，只需在 `automation-registry.services.ts` 註冊新的 `TriggerSpec` / `ActionSpec` 與模板步驟，調度與 `Grant`/`Receipt`/`Run` 層免改。
2. 有實際刪除需求時，可為 `Workflow` 補上軟刪除（保留歷史 Run 與稽核快照）。

## 重跑與對帳 · 取捨與反例

先按原步驟識別查證外部效果，再決定能否續跑。重跑需要可追溯的新執行紀錄。不得重發未知結果的寫入來探測成功與否。

[行為契約](SPEC.md)

## 操作介面

歷史查詢以擁有者、儲存庫、流程與修訂版識別。執行紀錄依選取的條件套用單一判斷函式。

## 執行狀態更新

由 Automation 的查詢管理輪詢。選取執行中的紀錄時每四秒更新，完成後停止。工作流程異動只刷新受影響儲存庫的相關查詢。
