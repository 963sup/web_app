# Repository Actions 規格 v1｜Workflows

2026-12-31 · M0～M3 · 依據同目錄 DESIGN.md 決策 01～05

本文件定義第一版可驗收行為，尚未實作。本文的「必須」與「不得」為驗收條件。後續能力與未決政策留在 DESIGN.md。

## 1. 目的

讓主管從 Repository → Actions → Workflows 管理流程，從模板建立 Workflow，手動啟動檢查，讓系統把需要處理的異常轉成 Issue。使用者能從 Run 查明檢查結果，從 Issue 追蹤處理進度。Run 成功只代表流程完成，異常是否解除須重新查證。

## 2. 範圍與里程碑

第一版只在單一 Repository 內執行。以不可變的 RepositoryId 界定範圍，改名不影響歷史。使用者手動啟動，後續判斷與開單自動完成。

| 階段 | 必須交付                                                               |
| ---- | ---------------------------------------------------------------------- |
| M0   | Repository → Actions → Workflows、最近的 Workflow runs 及首次使用畫面  |
| M1   | 一個內建 Workflow Template、配置表單、建立、讀取、編輯、啟停與版本保存 |
| M2   | Run workflow、預覽與正式執行、一個 Job 的循序 Steps、受控 Actions      |
| M3   | Run 歷史、Job Summary、Step Logs、授權驗證、重送保護及稽核驗收         |

M0～M3 合併驗收。讀取從 M0 起就要授權。任何業務寫入開放前，都必須具備第 11～15 節的保護。

## 3. GitHub Actions 語意

| 官方詞彙                     | 本版語意                                                                                     |
| ---------------------------- | -------------------------------------------------------------------------------------------- |
| Actions / Workflows          | Actions 是 Repository 的功能入口。Workflows 是其中的流程清單，單數 Action 指步驟可引用的操作 |
| Workflow Template            | 建立流程的起點。複製後由 Repository 獨立維護                                                 |
| Workflow                     | 包含觸發方式、輸入、權限、Job 與 Steps 的版本化定義                                          |
| `workflow_dispatch` / Inputs | 使用者手動發起，提供本次執行參數                                                             |
| Job / Step / Action          | Job 組織步驟。Step 在流程中引用一項有版本的可重用操作                                        |
| Context / Outputs / `if`     | 由可信上下文和前序步驟輸出決定後續步驟是否執行                                               |
| Workflow Run / Run Attempt   | 一次執行及其嘗試序次。第一版只有首次嘗試，序次為 1                                           |
| Status / Conclusion          | Status 表示進度，Conclusion 表示結束結果                                                     |
| Job Summary / Logs           | 供使用者閱讀的結果摘要及可追查的步驟紀錄                                                     |

沿用官方詞義，介面採結構化表單。下文的業務 Action 名稱是本產品契約示例，無須相容 GitHub YAML 或使用 GitHub 服務。

## 4. 業務責任

- 內部模組 `src/modules/automation` 管理模板、Workflow 版本、啟停、Run、步驟分派與紀錄。
- `collaboration` 決定 Repository 是否存在、是否封存及有效權限。
- `issues` 擁有 Milestone、Issue、編號與業務寫入。透過公開契約重查條件，原子地建立或取得既有追蹤單。
- `notifications` 沿用既有 Issue 事件。Workflow 不另外發送同一通知。
- 沿用平台的授權、執行與稽核契約。跨模組只用登記的公開 Port 或事件，不直接操作其他模組的集合。

## 5. 使用者故事

1. 主管能從模板選定里程碑，預覽可能建立的工作，確認後執行。
2. 協作者能從 Issues 開啟相關檢查，依授權查看或執行，並回到同一筆 Run。
3. 管理者能查出誰使用哪個版本、為何開單或略過，以及開單後中斷是否造成重複。

## 6. 入口與頁面

**Repository → Actions → Workflows**。採「集中治理、分散使用」。Repository 只設一個 Actions 入口。Workflows 是 Actions 內的流程清單，無須再點一層同名選單。

| 畫面或操作                       | 必須呈現的內容                                                                                                                                |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Actions 首次使用                 | 尚無 Workflow 時，有建立權限者直接看到 Choose a workflow。唯讀者看到空白說明                                                                  |
| Actions → Workflows              | All workflows 顯示所有可見流程的執行紀錄，選取流程名稱可篩選該流程的 Runs。有建立權限者可選 New workflow                                      |
| New workflow → Choose a workflow | 顯示可用模板的名稱、用途、必要權限與寫入效果。選擇 Configure 進入配置                                                                         |
| Configure                        | 有標籤的表單、欄位驗證、儲存及取消。取消不改變已儲存版本                                                                                      |
| 選定 Workflow                    | 顯示名稱、版本、目標、啟停狀態與 Workflow runs。依權限提供 Edit、Enable workflow 或 Disable workflow。已啟用且支援手動觸發時提供 Run workflow |
| Workflow run → Summary           | 顯示發起人、時間、版本、模式、結論、Job Summary 與獲授權的 Issue 連結。選取 Job 可查看各 Step 的狀態與 Logs                                   |

Issues 清單可直接開啟已配置的 Workflow，與 Actions 共用同一份定義、授權及執行紀錄。手機和桌面均可完成主流程。須區分載入中、沒有流程、已有流程但尚無 Run、無權及讀取失敗。不可見資源不得洩露名稱、數量或識別碼。

## 7. 內建模板：異常自動建立 Issue

第一版以「已關閉的 Milestone 仍有未結 Issue」驗收。這是 DESIGN.md 結案異常案例在單一 Repository 的應用。檢查條件屬於模板，執行器不得硬編碼里程碑規則。

| 項目      | 規格                                                                              |
| --------- | --------------------------------------------------------------------------------- |
| 名稱      | 必填，去除首尾空白後不得為空                                                      |
| 目標      | 當前 Repository，不能改選其他 Repository                                          |
| Milestone | 必選一個授權可見的里程碑，顯示編號與標題，保存穩定識別，執行時重新解析            |
| 標籤      | 可選當前 Repository 已有標籤，只在新建追蹤單時套用                                |
| 觸發      | 僅 `workflow_dispatch`                                                            |
| 本次輸入  | `preview` 為布林值，預設 true。正式執行須明確選擇並確認，顯示目標與可能寫入的內容 |

命中條件為指定 Milestone 的狀態是 `closed`，且同一 Repository 至少有一筆屬於該 Milestone 的 `open` Issue。查詢必須涵蓋完整符合範圍的資料，不能只檢查畫面當頁。

命中時建立一張「確認里程碑 #N 的未結工作」追蹤單。內文記錄檢查原因、未結數量與授權可見的來源連結。追蹤單本身不掛入該 Milestone，不更動原工作或里程碑，不自動指派、留言或結案。若已存在相同追蹤單，依第 12 節處理。

## 8. Workflow 生命週期

- 從模板複製後，首次儲存建立版本 1，狀態為 Enabled。儲存不觸發 Run。模板更新不覆寫既有 Workflow。
- 編輯儲存時驗證權限、目標、參數及預期版本。有效變更產生不可變的新版本。舊版仍供歷史 Run 查閱。遇到版本衝突須提示重新載入，不覆蓋他人變更。
- Disable 阻止新 Run，保留版本與紀錄，不自動取消已接受的 Run。Enable 恢復手動執行，不補跑。啟停不得改寫歷史。
- 已封存 Repository 禁止建立、編輯、啟停和新執行。獲授權者仍可查閱歷史。第一版以停用下架流程，不提供永久刪除。

## 9. Job、Steps 與 Actions

單一 Job `check` 依序執行以下步驟。Step ID 在 Job 內唯一。操作與版本必須在可信清單中，輸入與輸出均驗證。拒絕未知版本、跨範圍參照與任意指令。

| Step ID   | 操作                                                                    | 輸出與條件                                                                                  |
| --------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `inspect` | `issues/list@v1` 透過 Issues 契約取得里程碑狀態、未結數量及既有追蹤關聯 | 輸出 `has_anomaly`、未結數量、必要參照及判斷依據                                            |
| `track`   | `issues/create@v1` 透過 Issues 契約建立或沿用追蹤單                     | 僅在 inspect 成功、`steps.inspect.outputs.has_anomaly` 為 true 且 `preview` 為 false 時執行 |
| `summary` | 產生 Job Summary                                                        | 彙整新增、沿用、略過或失敗的理由。前序失敗仍須留下安全摘要，不掩蓋原始失敗                  |

預覽僅讀取業務資料，可以保存 Run 及稽核紀錄。不得開單、通知或呼叫付費模型。預覽與正式執行是兩個 Run，正式執行必須重新查詢。若確認後版本已變更，要求重新檢視再送出。

## 10. Workflow Runs

接受請求時固定 Repository、Workflow 版本、輸入、發起人、受限執行身分與 Run ID。先持久化 Run，再執行具副作用的步驟。

- Status 依序為 `queued`、`in_progress`、`completed`。結束前不填 Conclusion。完成後不可回到執行中。
- Run 及 Job 的 Conclusion 為 `success` 或 `failure`。Step 另可為 `skipped`，須記錄原因。未命中、預覽或安全沿用既有單可成功，讀取失敗與權限拒絕不可回報無異常。
- 清單依建立時間由新到舊排列。重新整理或重啟後仍能查回結果。使用者另行啟動建立新 Run，技術重送沿用原請求。

## 11. Permissions

| Repository 有效權限 | 第一版允許操作                                |
| ------------------- | --------------------------------------------- |
| Read                | 查看獲授權的 Workflow、Runs、摘要與 Logs      |
| Write               | 包含 Read，可建立、編輯、啟停、預覽及正式執行 |
| Admin               | 包含 Write，仍受企業政策與原業務模組限制      |

不新增 Actions 專用角色。團隊成員與外部協作者均按有效授權判斷。每次讀取、啟動及寫入都由伺服器驗證，入口不授予權限。

借用 `GITHUB_TOKEN` 的受限執行語意。手動 Run 的權限不得超過發起人當前權限、政策上限、有效委派與宣告權限的交集。預覽只允許 `issues: read`，正式執行最多 `issues: write`，未列資源為 `none`。不保存個人憑證。寫入交易內重查授權、封存、來源狀態與資料可見性。

## 12. 不變條件與冪等

1. 同一次送出的請求重送只取得原 Run。相同請求識別搭配不同輸入或版本須拒絕。回傳歷史前重驗身分與可見性。
2. 相同 Repository、檢查類型及 Milestone 固定識別對應同一追蹤關聯。不同 Run、Workflow 副本、版本或同時操作均不得重複開單。不得以標題或 Run ID 判斷業務重複。
3. Issues 在同一交易中保證條件重查、去重、編號分配、Issue 建立及關聯一致。已有未結追蹤單就沿用，不改寫人工內容。已結案則略過並提示人工確認，本版不重開或另建。
4. 寫入前異常已解除則略過。建立成功不等於異常解除，後續檢查也不自動關閉追蹤單。

## 13. 失敗處理

| 情境                                       | 必須行為                                                                         |
| ------------------------------------------ | -------------------------------------------------------------------------------- |
| 啟動前無權、停用、版本過期或輸入無效       | 明確拒絕，不建立可執行 Run，不寫入業務資料                                       |
| Run 開始後撤權、封存、來源失效或資料不完整 | 停止業務寫入，記錄失敗，避免洩漏受限內容                                         |
| 查詢或操作失敗                             | 略過依賴該結果的寫入，保留失敗步驟與安全原因                                     |
| 開單後、保存 Run 結果前中斷                | 恢復時先核對既有關聯。能確認則補記原單，無法確認則標示失敗及待核對，禁止盲目重送 |
| 摘要失敗但 Issue 已建立                    | Run 記錄失敗及已發生的效果，不刪除或重建 Issue                                   |

## 14. 持久化

必須可還原 Workflow 設定、不可變版本、啟停狀態、Run 與步驟結果、請求去重依據、業務關聯及稽核資料。歷史顯示使用當時版本，資料存取遵循當前授權。資料損毀應明確失敗。資料庫結構、索引與排程技術不在本版指定。

## 15. 稽核與日誌

記錄建立、編輯、啟停、啟動、拒絕及執行結果。包含時間、操作者、執行身分、Repository、版本、可用的 Run 與 Step 識別、結果、原因及受控的 Issue 參照。不得記錄金鑰、權杖、Cookie、完整敏感輸入或未過濾的供應商錯誤。授權失效後，摘要、日誌及連結不得洩露原內容。

## 16. 驗收條件

| 編號  | 操作或前提                                         | 預期結果                                                                   |
| ----- | -------------------------------------------------- | -------------------------------------------------------------------------- |
| M0-01 | 手機與桌面進入尚無流程的 Repository                | 只有一個 Actions 入口。Write 直接看到 Choose a workflow，Read 看到唯讀說明 |
| M0-02 | 從 Actions 的 Workflows 清單與 Issues 開啟同一流程 | 共用版本與權限，能回到同一 Run                                             |
| M0-03 | 已有流程，從 All workflows 選定一個 Workflow       | 只列該流程的 Runs。尚無執行紀錄時仍可查看流程，具權限者可用 New workflow   |
| M1-01 | 建立、編輯並更新來源模板                           | 已儲存的流程不隨模板變更，歷史 Run 仍顯示原版本                            |
| M1-02 | 並行編輯、停用後啟動、再次啟用                     | 舊版提交遭拒，停用時禁止新 Run，啟用不補跑                                 |
| M2-01 | 里程碑未關閉或沒有未結工作                         | track 略過，摘要說明未命中，零開單                                         |
| M2-02 | 已關閉里程碑有兩筆未結工作，先預覽再正式執行       | 預覽零寫入業務資料，正式執行只建一張追蹤單，原兩筆不變                     |
| M2-03 | 預覽後解除異常，或寫入前已解除                     | 正式執行重查後略過，不開單                                                 |
| M3-01 | 同一請求重送十次；兩人分別同時送出                 | 前者只有一個 Run，後者各有 Run。同一異常至多一張追蹤單                     |
| M3-02 | 建單後中斷再恢復，或追蹤單已關閉                   | 恢復時找回原單；已關閉則提示人工確認，不重複建立                           |
| M3-03 | 越權啟動、跨庫輸入、執行途中撤權或封存             | 拒絕新增異動，受限資訊不外洩，留下安全稽核紀錄                             |
| M3-04 | 來源讀取失敗或重啟後查閱歷史                       | 讀取失敗不當作零筆，歷史結果與實際業務效果可追查                           |

## 17. 不在第一版範圍

事件與 Cron 自動觸發、持續背景委派、Cancel / Re-run 操作、並行編排、Matrix、Reusable Workflow、Environment 核准、Secrets 管理、Artifact、AI、跨 Repository 及企業繼承、自訂指令、自由編排與 Marketplace 均留在 DESIGN.md。未交付功能不顯示可操作入口。

官方語意參考：[GitHub Mobile 的 Actions 入口](https://github.blog/changelog/2023-05-09-introducing-actions-on-the-repository-view-on-github-mobile/)、[執行歷史](https://docs.github.com/en/actions/how-tos/monitor-workflows/view-workflow-run-history)、[Workflow Templates](https://docs.github.com/en/actions/how-tos/write-workflows/use-workflow-templates)、[Workflow 語法](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax)、[手動執行](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)。
