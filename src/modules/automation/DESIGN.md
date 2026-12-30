# Repository Actions 設計與 GitHub Actions 能力清單

2026-12-31 · main 4ea664d · M0～M3 已交付。產品決策見第 7 節，Event Trigger 決策見第 8 節，角色及指派見第 9 節。

## 1. 從第一性原理界定責任

企業把重複工作委派給系統，需要知道何時觸發、使用哪些事實、誰有權執行、實際做了什麼、結果能否查證。主管可以只預覽檢查結果，也可以啟用異常自動開單。兩者共用一份 Workflow。

**詞彙原則**：優先沿用 GitHub Actions 官方名稱。能以現有機制組合的需求就寫出組合方式。借用到企業場景時保留官方原義，另外說明應用程式要負責的業務保證。遇到無法直接對應的需求，先記錄具體行為與限制，標示「設計中」，暫不新增產品專用詞條、資料表或引擎。

## 2. 以官方語意組合能力

| 使用者需要         | GitHub Actions 對應                                    | 在案場如何使用                                                       |
| ------------------ | ------------------------------------------------------ | -------------------------------------------------------------------- |
| 重複使用公司的設定 | Workflow Template 或 Reusable Workflow                 | 從範本複製後自行調整，或引用公司維護的指定版本                       |
| 手動檢查或定時巡查 | `workflow_dispatch`、`schedule`                        | 同一份 Workflow 接受手動與排程觸發                                   |
| 取得及判斷資料     | Context、Inputs、Step Outputs、`if`                    | 查詢步驟輸出符合條件的工作，下一步依結果決定是否開單                 |
| 預覽               | 布林 Input、`if`、Job Summary                          | 預設只讀，跳過有業務副作用或模型費用的步驟                           |
| 執行可重用操作     | Step、`uses`、Action                                   | 既有業務模組提供授權查詢、建立 Issue、通知等能力                     |
| 追查執行與處理結果 | Workflow Run、Run Attempt、Logs、Job Summary、Artifact | 查看每次檢查的依據、略過原因與結果，下一次再從 Issues 確認是否已指派 |

**GitHub Actions** 是官方產品名稱。本庫的 **Actions** 是 Repository 入口，**Workflows** 是其中的流程清單，單數 **Action** 表達可重用操作。Workflow 定義流程，Run 記錄某次執行，Job 組織 Steps，Step 可引用 Action。手動與排程可以共用一份定義，簡單查詢仍可直接使用原業務頁。

唯讀檢查可以使用查詢 Action。停用通知、寫入和 AI 後，仍應能出具檢查摘要。若整個 Workflow 已停用，Issues 仍能獨立查詢和指派。通知投遞成功與工作已有負責人是兩個不同事實。

## 3. 與現有程式庫的邊界

Workflow 版本、判斷與執行狀態由以下模組管理 `src/modules/automation`。首個作用範圍為 Repository，以不可變 RepositoryId 辨識。組織、企業待有跨案場案例再擴充。Team、User 先作為主體或收件對象。

| 所有者                      | 保留的決策與契約                                         |
| --------------------------- | -------------------------------------------------------- |
| automation                  | 定義、版本、適用條件、分派、流程狀態、重放及取消         |
| collaboration               | Repository 的存在、封存、可見性、團隊與協作者有效權限    |
| organization / enterprise   | 成員、團隊、企業歸屬及其有效性                           |
| issues / operations         | 工作狀態、出勤、結算等領域事實與拒絕條件                 |
| notifications               | 收件資格、通知投遞與去重，先查既有事件訂閱以避免雙發     |
| platform                    | 盤點並沿用 execution、authorization、audit 的通用契約    |
| interfaces / infrastructure | 可信入口、跨模組組裝，以及供應商 SDK、排程與佇列技術實作 |

新增依賴時依 [模組契約](../AGENTS.md) 與 [架構配置](../../../architecture.config.mjs) 登記 purpose、owns、decides、consumes。跨模組只使用已註冊的公開 ports 或事件，禁止讀寫其他模組的集合。若缺命令契約，先由業務所有者公開最小能力。Domain 不依賴 Firebase、模型或平台 SDK。組裝層以明確清單注入操作，不建立全域服務定位器。

## 4. GitHub Actions 能力對照

以下為 GitHub 官方功能對照，最後一欄是本產品提案。GitHub Web 的能力不能直接推定 GitHub Mobile 也支援。方案、可見性、觸發事件及執行環境可能限制功能。

| #   | GitHub 原生能力                                                                                                                                                                                     | 主要機制                                                                                              | 本產品建議                                       |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| 01  | [事件觸發](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)                                                                                        | push、issues、issue_comment、pull_request、release、workflow_run、repository_dispatch、活動型別及篩選 | 先接 Issue 事件，區分事實與命令                  |
| 02  | 手動執行                                                                                                                                                                                            | workflow_dispatch，文字、布林、數字、選項、環境輸入                                                   | 使用者從案場表單預演、確認與執行                 |
| 03  | 定時排程                                                                                                                                                                                            | schedule、Cron，可能延遲                                                                              | 案場時區、漏跑補償、同一時段去重                 |
| 04  | 條件與運算式                                                                                                                                                                                        | if、事件欄位、success()、failure()、cancelled()、always()                                             | 欄位與運算符白名單，缺資料時明確標示未知         |
| 05  | [流程編排](https://docs.github.com/en/actions/concepts/workflows-and-actions/workflows)                                                                                                             | 儲存庫內 YAML、jobs、steps、uses、run                                                                 | 先用有型別的定義與循序步驟                       |
| 06  | [相依與並行](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)                                                                     | needs、concurrency group、cancel-in-progress                                                          | 以案場及業務目標限制競爭，另做冪等               |
| 07  | [矩陣](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax)                                                                                                          | matrix、include、exclude、max-parallel、fail-fast                                                     | 後續按獲授權的案場批次執行，個別回報             |
| 08  | [可重用操作](https://docs.github.com/en/actions/concepts/workflows-and-actions/custom-actions)                                                                                                      | JavaScript、Docker、Composite、版本參照                                                               | 只開放平台註冊的 Business Actions                |
| 09  | [可重用流程](https://docs.github.com/en/actions/reference/workflows-and-actions/reusing-workflow-configurations)                                                                                    | workflow_call、inputs、outputs、secrets、模板                                                         | 區分複製與固定版本引用，升級前看差異             |
| 10  | [上下文](https://docs.github.com/en/actions/reference/workflows-and-actions/contexts)與配置                                                                                                         | github、inputs、steps、needs、vars、env、secrets、GITHUB_TOKEN、OIDC                                  | 受控欄位、最小權限、短效憑證，金鑰只在伺服器解析 |
| 11  | [環境保護](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/review-deployments)                                                                                   | 部署環境、審核者、等待計時器、分支限制                                                                | 借用核准關卡；會簽、代理、補件需另定業務規則     |
| 12  | [執行器](https://docs.github.com/en/actions/concepts/runners/github-hosted-runners)                                                                                                                 | GitHub-hosted、self-hosted、標籤與群組                                                                | 先用受管服務，禁止租戶執行任意腳本               |
| 13  | [產物](https://docs.github.com/en/actions/concepts/workflows-and-actions/workflow-artifacts)與快取                                                                                                  | Artifact 傳遞及保存結果，Cache 重用依賴                                                               | 區分暫存結果、可丟棄快取與正式文件版本           |
| 14  | [監控](https://docs.github.com/en/actions/how-tos/monitor-workflows/use-the-visualization-graph)與[重跑](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs) | 執行圖、逐步日誌、取消、重跑全部或指定 Job                                                            | 顯示原因、耗時、成本、已完成效果與可重試範圍     |
| 15  | [治理](https://docs.github.com/en/organizations/managing-organization-settings/disabling-or-limiting-github-actions-for-your-organization)與 Marketplace                                            | 組織政策限制可用 Actions 和流程，市場提供第三方操作                                                   | 先做內部核准清單，再評估跨公司模板               |

GitHub 的部署核准、並行控制與重新執行可供參考。長期等待、業務補償、正式文件保存、跨公司隔離及「重試不重複入帳」都需要本產品另行定義與驗證。

### 4.1 GitHub Actions 語意詞典

本節供閱讀 GitHub 文件及對齊產品語言。左欄沿用 GitHub 名稱，中欄解釋原生語意，右欄是本產品的取捨或例子。列入詞典不代表承諾相容 GitHub YAML、提供同名選單或實作所有功能。

#### 定義、組合與重用

| GitHub 詞條                            | 原生語意                                                  | 企業產品對照                              |
| -------------------------------------- | --------------------------------------------------------- | ----------------------------------------- |
| GitHub Actions                         | GitHub 的自動化產品名稱                                   | Actions 是對外入口，automation 是內部模組 |
| Repository                             | 保存程式碼與流程定義的儲存庫                              | 工作場所及授權範圍，以固定 ID 辨識        |
| Workflow                               | 由事件、工作與執行設定組成的流程                          | 可發布的業務流程，如施工日報              |
| Workflow file / YAML                   | `.github/workflows/` 下的 YAML 定義檔                     | 儲存格式設計中，先定義資料語意            |
| Job                                    | 一組由同一個 Runner 執行的步驟，亦可在 Job 層呼叫共用流程 | 有獨立調度需求才引入                      |
| Step                                   | Job 中依序執行的單位，可呼叫 Action 或執行指令            | 流程內一次具體操作，附輸入和條件          |
| Action                                 | 可由 Step 引用的可重用功能                                | 如 `issues.comment@1`，由業務模組執行     |
| `uses` / `run`                         | 引用操作或共用流程／執行命令                              | 僅允許已註冊操作，不接受任意 Shell        |
| Action metadata                        | `action.yml` 或 `action.yaml` 宣告輸入、輸出與執行方式    | 對應版本化操作契約                        |
| JavaScript / Docker / Composite Action | 分別以程式、容器或多個組合步驟實作 Action                 | 實作方式由平台管理                        |
| Reusable Workflow                      | 以 `workflow_call` 公開，呼叫方在 Job 層引用              | 多案場引用指定版本的公司流程              |
| Caller / Called Workflow               | 發起呼叫與被呼叫的兩個流程                                | 記錄呼叫鏈，權限不得因引用而擴張          |
| Workflow Template                      | 建立新流程的起始範本                                      | 複製後獨立維護，與固定版本引用分開        |
| Ref / SHA / Tag                        | 分支或標籤等參照可移動，完整 Commit SHA 指向特定提交      | 發布時固定可追溯版本，重跑保留原參照      |
| Marketplace                            | 尋找及分享操作的目錄                                      | 先用內部核准清單，第三方擴充設計中        |

#### 事件、資料與控制

| GitHub 詞條                                            | 原生語意                                          | 企業產品對照                           |
| ------------------------------------------------------ | ------------------------------------------------- | -------------------------------------- |
| Event / Payload                                        | 已發生的事件及其附帶資料                          | Issue 已建立；敏感內容僅保存必要參照   |
| Trigger / `on`                                         | 訂閱哪些事件可啟動流程                            | 哪些案場事件應觸發評估                 |
| Activity type / Filter                                 | 依事件子類型、分支、路徑等篩選                    | 先篩選建立或重新開啟，再評估業務規則   |
| `workflow_dispatch`                                    | 手動、CLI 或 API 指定輸入啟動                     | 主管按下檢查並選擇範圍                 |
| `repository_dispatch`                                  | 透過 API 發送自訂事件                             | 受信任的外部系統整合                   |
| `workflow_run`                                         | 依其他流程的執行事件觸發                          | 連動時限制因果深度，重查身分           |
| Schedule / Cron                                        | 依時間表觸發，可能延遲                            | 區分預定時刻與實際起跑時間             |
| Context                                                | 在運算式可取得的結構化資訊，各位置可用範圍不同    | 僅暴露已授權欄位，不信任事件文字       |
| `github` / `job` / `runner`                            | 事件與儲存庫、當前工作、執行環境                  | 案場、觸發者與執行環境分開             |
| `steps` / `needs` / `jobs`                             | 先前步驟、直接相依工作、共用流程的工作結果        | 只傳遞已宣告且允許讀取的結果           |
| Input / `with` / Output                                | 宣告輸入、呼叫時帶入參數、回傳結果                | 用 Schema 驗證兩端                     |
| Expression / Condition / `if`                          | 運算式取得或計算值，條件決定是否執行              | 白名單運算符，未知值不得視為通過       |
| `success()` / `failure()` / `cancelled()` / `always()` | 依前序狀態或取消狀態控制條件                      | 分開處理失敗、取消、清理與補償         |
| Dependency / DAG                                       | `needs` 表達前置工作，形成有向無環圖              | 驗證相依，拒絕循環                     |
| Strategy / Matrix                                      | 以參數組合展開工作，`include`、`exclude` 調整組合 | 跨案場批次執行前逐一授權               |
| `max-parallel` / `fail-fast`                           | 限制矩陣並行數，決定失敗時是否取消其他矩陣工作    | 控制負載及失敗影響範圍                 |
| Concurrency / `cancel-in-progress`                     | 同群組執行互斥，可設定取消執行中的工作            | 只解決競爭，業務去重另有契約           |
| `timeout-minutes` / `continue-on-error`                | 執行時間上限與錯誤是否影響後續結果                | 逾時可能已產生效果，不可自動視為未執行 |

#### 執行身分、資源與治理

| GitHub 詞條                                        | 原生語意                                   | 企業產品對照                       |
| -------------------------------------------------- | ------------------------------------------ | ---------------------------------- |
| Runner / `runs-on`                                 | 執行 Job 的運算環境及選擇條件              | 有能力執行不代表有權操作           |
| GitHub-hosted / Self-hosted Runner                 | GitHub 代管或自行管理的執行器              | 先採平台受管執行                   |
| Runner Group / Label                               | 分組管理可用範圍，以標籤選取能力           | 分離租戶與資源調度                 |
| Container / Service Container                      | 工作執行容器及附屬服務                     | 技術細節不進入業務規則             |
| Environment                                        | 有名稱的部署目標，可附保護規則與機密       | 借用核准關卡，與案場範圍分開       |
| Environment Variable / `env`                       | 在工作流程、工作或步驟指定環境值           | 與部署 Environment 有不同生命週期  |
| Configuration Variable / `vars`                    | 可跨流程重用的非機密設定                   | 公司預設值、案場設定               |
| Secret / `secrets`                                 | 受控的機密值                               | 執行器按需解析，不送進模型或日誌   |
| Permissions / `GITHUB_TOKEN`                       | 限制工作取得的自動權杖可存取的 GitHub 資源 | 明確委派，原業務模組仍重驗有效權限 |
| OIDC                                               | 以身分聯邦向外部服務換取短效憑證           | 外部整合備選，避免共用長效金鑰     |
| Actor / Triggering Actor                           | 原始執行者與發起重跑者可能不同             | 另記實際執行身分，重跑時重新授權   |
| Protection Rules / Required Reviewers / Wait Timer | 部署前可要求審查、等待或符合其他限制       | 企業會簽、補件、代理仍在設計中     |

#### 紀錄、結果與恢復

| GitHub 詞條                              | 原生語意                                                    | 企業產品對照                       |
| ---------------------------------------- | ----------------------------------------------------------- | ---------------------------------- |
| Workflow Run / Run ID / Run Number       | 某次流程執行、儲存庫內識別碼、該流程的執行序號              | 一次業務流程可追溯至來源與版本     |
| Run Attempt / Re-run                     | 同一 Run 重新執行時增加嘗試次數，可重跑全部、失敗或指定工作 | 另記步驟層級技術重試，兩者不可混計 |
| Status / Conclusion                      | 當前階段與完成結論，如 completed 與 failure 可同時成立      | 完成、成功、達成業務目標分別判斷   |
| Outcome / Conclusion                     | Step 的原始結果及套用 continue-on-error 後的結論            | 保留原始失敗，避免警告被掩蓋       |
| Cancel / Skip                            | 中止執行或因條件而略過                                      | 與撤回已完成異動分開               |
| Check Suite / Check Run                  | 與提交關聯的一組檢查及個別檢查                              | 可借用檢查摘要，與業務異常分開     |
| Visualization Graph / Logs / Job Summary | 執行相依圖、逐步紀錄及工作摘要                              | 按授權查看結果與失敗原因           |
| Artifact / Retention                     | 執行產生的檔案及保存期限                                    | 發布成正式文件後由文件政策保存     |
| Cache / Cache Key                        | 以鍵重用可重建資料以加速後續工作                            | 不用於保存核准、費用與稽核證據     |

補充參考：[官方核心概念](https://docs.github.com/en/actions/get-started/understand-github-actions)、[工作流程語法](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax)、[操作描述檔](https://docs.github.com/en/actions/reference/workflows-and-actions/metadata-syntax)、[上下文](https://docs.github.com/en/actions/reference/workflows-and-actions/contexts)。

## 5. 執行與治理設計提案（設計中）

### Workflow 與 Workflow Run

- Workflow 保存適用的 Repository、觸發條件、輸入、工作與步驟。發布後固定定義與引用版本，保留發布人。停用阻止新觸發，在途工作的處理見決策 05。
- Workflow Run 保留來源事件、執行身分、定義版本、Run Attempt 與各 Job、Step 的狀態及結果參照。重跑與單一步驟的技術重試分開記錄。暫不決定持久化結構。
- 以 [Job Summary](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-commands#adding-a-job-summary) 呈現本次檢查原因與結果。連續四次命中同一異常可有四次 Run，對應同一張未結案的 Issue。跨次去重及中斷後的恢復仍在設計中，不能只靠日誌或快取。

### Action 契約

操作宣告版本、Inputs、Outputs、可用範圍、最低權限、費用與副作用。例如 `issues.comment@1` 是本庫示例，透過 Issues 公開命令驗證並回傳留言參照。未知操作、未知版本或未授權的資源一律拒絕。只允許註冊項目，禁止從使用者文字、模型或匯入檔案載入任意程式。

### 需要由產品保證的行為（設計中）

1. 只接受已提交的業務事件。先查既有投遞保證，再決定如何處理漏送、重送及循環觸發。
2. 以可信時鐘、明確身分及已授權事實判斷。區分無符合資料、資料不足與權限不足。後兩者不能當成異常已解除。
3. 手動啟動以當前身分驗證操作資格，執行身分另依決策 03 限制。背景操作需有明確委派。原業務模組在寫入交易內重驗權限、目標狀態與資格。核准綁定版本、參數及目標修訂，內容改變須重審。
4. Concurrency 限制同時執行。重送是否產生第二次業務效果，由業務所有者交易內去重。技術重試與發布新版不得重設同一異常的開單去重依據。外部服務回應遺失且無法保證冪等時，先對帳再決定是否重試。
5. 取消只阻止未完成的操作。已完成的異動需經原業務模組授權處理。查看結果及產物時重驗可見性，日誌排除機密、原始個資、GPS 及未過濾的供應商錯誤。

## 6. 第一個 Workflow Template：異常自動建立 Issue

**使用者價值**：把需要人工處理的異常帶進既有 Issues 清單。沿用 Issue 的負責人、標籤、留言與結案機制，無須維護第二份異常清單。Workflow Run 說明本次檢查做了什麼，Issue 追蹤後續由誰處理。流程成功與異常解除分別查證。

例如專案已關閉，仍有未完成工作。檢查步驟確認狀態後，在設定的 Repository 建立「請確認專案結案前的未完成工作」，附上可公開給該 Repository 的原因與來源連結。若檢查對象本身就是未指派的 Issue，直接連回原單，避免為同一件事再開一張單。

| 順序 | 官方語意                                 | 本產品設計                                                                            |
| ---- | ---------------------------------------- | ------------------------------------------------------------------------------------- |
| 1    | Workflow Template / Configure            | 選擇檢查條件、目標 Repository 與標籤，預覽後儲存 Workflow                             |
| 2    | Event / `schedule` / `workflow_dispatch` | 事件、排程或手動觸發同一份 Workflow                                                   |
| 3    | Step / Outputs / `if`                    | 讀取已授權事實。無異常就略過開單，無法判斷或讀取失敗則在 Run 顯示原因                 |
| 4    | Action                                   | 正式執行前重查狀態與權限。仍有異常時，透過 Issues 公開命令建立或沿用 Issue            |
| 5    | Job Summary / Workflow Run               | 顯示新增、沿用、略過或失敗，依檢視者權限連回 Issue。若需通知，優先沿用既有 Issue 事件 |

### 驗收案例與設計中細節

| 給定情境                                         | 預期結果                                                                                                                       |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| 預覽、來源資料不足或寫入前異常已解除             | 不開單，分別說明預覽、無法判斷或已解除                                                                                         |
| 相同異常反覆命中、並行執行、重跑或開單成功後中斷 | 至多建立一張對應 Issue，重試能取得原單。建議由 Issues 在交易內依目標 Repository、檢查項目及來源資源識別，避免只比標題或 Run ID |
| 自動建立的 Issue 也會觸發流程                    | 排除自身產生的連鎖事件，不重複開單                                                                                             |
| 流程讀取的來源比目標 Repository 更私密           | 不在標題、內容、連結或摘要洩漏受限資料，無法安全呈現時拒絕開單                                                                 |
| 發現權限已撤銷或目標已封存                       | 寫入前重查並拒絕，Run 保留可安全顯示的原因                                                                                     |
| 原單已關閉但條件仍成立，或異常解除後再次出現     | 里程碑模板略過並提示人工確認，其他模板另議                                                                                     |

後續模板可用相同語意組合施工日報。出勤與工作紀錄透過 Steps 彙整，Job Summary 顯示摘要，Artifact 保存草稿。AI、核准與正式文件保存另議。

## 7. 產品架構決策 01～05

### 01 產品入口（已決議）

**Repository → Actions → Workflows，集中治理、分散使用。**

- 對外只使用 Actions。Workflows 是 Actions 內的清單，不增加額外的中轉頁。內部模組名稱及目錄保持不變，見第 3 節。
- All workflows 顯示跨流程的執行紀錄。選擇單一 Workflow 後查看它的 Workflow runs。選取一次 Run 進入 Summary，選取 Job 查看各 Step 的 Logs。
- Issues 等業務頁可直接開啟具權限的流程。所有入口共用已發布定義、授權、去重及稽核，同一次執行只有一筆權威紀錄。
- 手機與桌面沿用相同名稱與資源關係。版面及操作位置按平台調整，實作前核對 iOS、Android；本產品的表單、預覽及情境入口屬業務設計。

官方參考：[GitHub Mobile 的 Actions 入口](https://github.blog/changelog/2023-05-09-introducing-actions-on-the-repository-view-on-github-mobile/)、[查看執行歷史](https://docs.github.com/en/actions/how-tos/monitor-workflows/view-workflow-run-history)。

### 02 第一個使用者價值與交付形式（已決議）

**Repository → Actions → Workflows**。已有流程時選 New workflow；首次使用可直接進入 Choose a workflow。選擇模板後以 Configure 設定並儲存 Workflow。從流程頁使用 Run workflow 手動執行，並在 Workflow runs 查看結果。

- 平台先提供內建 Workflow Templates。Repository 從模板建立可自行配置的 Workflow，使用者可以從業務頁觸發已授權的流程。
- Workflow Template 是建立起點。模板改版不自動覆寫已儲存的 Workflow。需要集中共用時再採 Reusable Workflow，明確引用版本。
- Workflow 定義流程，Workflow Run 記錄一次執行。Step 引用可重用的 Action，業務模組負責操作與授權。產業差異放在模板與操作參數。
- 首個模板將異常自動轉成 Issue。以是否減少漏處理、是否避免重複開單來驗證價值。具體檢查條件與時程仍在設計中。

### 03 執行權限（已決議）

[Organization](../organization/DESIGN.md) 管理組織角色、分配及基本權限。[Collaboration](../collaboration/DESIGN.md) 管理六種庫角色、單庫分配及有效操作。Actions 只消費操作判定，不自行比較角色或保存權限副本。取消、重跑與敏感資源仍屬後續設計。

- **Actor / Triggering Actor**：分別記錄原始觸發者、發起重跑者與實際執行身分。手動執行須檢查當前使用者權限，事件及排程使用明確委派的身分。重跑不繼承發起重跑者的額外權限。
- **`GITHUB_TOKEN`**：借用每個 Job 在 Repository 內取得受限權限的語意。由可信伺服器提供執行身分，不要求另建使用者或保存個人憑證。
- **`permissions`**：Workflow 或 Job 宣告必要資源的 `read`、`write`、`none`。明確列出任一權限時，未列者為 `none`。產品只允許政策上限、有效委派及本次宣告的交集。缺乏授權即拒絕。原業務模組在寫入交易內重驗資源與資格。
- **Environment / Protection Rules / Required Reviewers**：敏感 Job 滿足保護條件後才能執行。核准不能取代原業務授權。權限提升或敏感資料用途、輸出位置變更須重新確認委派。
- **驗收**：有 Write 的協作者可以編輯異常開單流程，但自行加上讀取薪資的宣告不會取得薪資權限。來源比目標 Issue 更私密時，不得藉自動化公開內容。

**設計中**：第 8 節以外的背景委派期限及撤銷傳播，敏感資料流向如何審查，哪些 Job 需要核准及代理核准規則。

官方參考：[手動執行](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)、[GITHUB_TOKEN](https://docs.github.com/en/actions/concepts/security/github_token)、[permissions](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#permissions)、[部署審核](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/review-deployments)。

### 04 時間與提醒政策（採用官方語意，業務政策設計中）

**排程決定何時檢查，條件決定是否異常，Action 決定如何處理。** 時間門檻由模板配置，避免將特定案場制度寫進執行器。

| GitHub Actions 語意                        | 本產品對應                                                                                                   |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| Event / `on` / `types`                     | 依業務事件及活動類型啟動檢查。新建事件只發生一次，若要判斷經過時間，仍需到期後再次檢查                       |
| `schedule` / Cron / `timezone`             | 依時刻觸發。官方預設 UTC，可指定 IANA 時區，例如 `Asia/Taipei`。記錄預定時刻及實際執行時刻，排程可能延遲     |
| `workflow_dispatch` / Inputs / Variables   | 手動與排程共用 Workflow。排程使用已保存設定，不依賴只在手動執行才填寫的參數                                  |
| Context / Step Outputs / `if`              | 以可信時鐘與已授權的最新事實計算，輸出是否符合條件。資料不全時明示無法判斷，不自動開單                       |
| `concurrency.group` / `cancel-in-progress` | 同一 Repository 的相關 Run 或 Job 可限制並行。排隊與取消只控制執行順序，跨次開單及通知去重仍由原業務模組保證 |
| Action / Job Summary                       | 新異常可建立 Issue，已有對應未結案單則沿用。優先使用既有 Issue 通知，摘要列出新增、沿用、略過與失敗          |

**驗收示例**：若模板設定自建立滿 48 個實際小時才檢查未指派工作，47:59:59 未達門檻，48:00:00 達標。排程延遲至第 49 小時才執行，若已指派則略過。若仍未指派，連回原 Issue，避免再開一張。數字只供示例。

**設計中**：從建立或最後解除指派起算、曆時或工作日曆、時區繼承與夏令時間、漏跑補算、排隊或取消策略、提醒頻率與升級、異常再次出現時重開或另建 Issue。

官方參考：[事件與排程](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)、[Workflow 語法](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#onschedule)、[並行控制](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)。

### 05 發布與中止（採用官方語意，例外處理設計中）

**分開管理 Workflow 定義及 Workflow Run。** 定義是否啟用、一次執行是否完成、業務效果是否已發生，分別判斷。

| GitHub Actions 語意                          | 本產品對應                                                                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Workflow file / Ref / SHA                    | 將儲存庫版本對應為已發布的流程版本。新排程使用當前生效版本，Run 固定原定義與引用版本。草稿不影響既有 Run                       |
| Enable / Disable                             | 停用保留定義與歷史，阻止新觸發，停用期間禁止重跑既有 Run 或 Job。停用本身不取消既有 Run。重新啟用後恢復接受觸發                |
| Cancel workflow run                          | 對指定的排隊中或執行中 Run 提出取消，保留已完成的步驟與結果。取消不會刪除已建立的 Issue，也無法收回已發出的通知                |
| Re-run all jobs / failed jobs / specific job | 沿用原始版本及原始觸發身分，失敗或指定 Job 重跑時包含依賴它的下游 Jobs。驗證重跑者資格及原執行授權是否仍有效，原授權撤銷即拒絕 |
| Run ID / Run Attempt                         | 重跑保留 Run ID、增加 Attempt，保留各次結果。另行手動啟動則建立新 Run。兩者都需重查業務事實並避免重複開單                      |
| Review deployments / Approve / Reject        | 借用受保護 Job 的核准關卡。核准綁定已審閱的版本、參數及目標修訂，不移用至其他內容                                              |

**驗收示例**：版本 1 已開單，更新摘要前中斷。版本 2 發布後重跑原 Run，仍使用版本 1，取得既有 Issue 並補記結果。若 Workflow 已停用或原授權已撤銷，拒絕重跑。

**設計中**：發布審核與回復舊版本、停用時等待核准的 Run 是否另行暫停或取消、封存或撤權如何中止在途操作、外部結果未知時如何對帳與補償、刪除及紀錄保存期限。任何待決方案都不得允許已撤權的身分繼續寫入。

官方參考：[停用與啟用](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows)、[取消執行](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/cancel-a-workflow-run)、[重新執行](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs)。

## 8. Event Trigger 決策 01～05（已決議）

本節編號只適用於事件觸發。第 7 節保留原有產品決策。M4 和 M5 的可驗收行為見 [SPEC.md](./SPEC.md)。

### 01 事件來源

Issues 擁有里程碑狀態。狀態變更與 Domain Event 在同一交易寫入 Transactional Outbox。沿用平台重試與 dead letter，由組裝層依類型分派至 Automation。既有通知投遞器須辨識新事件，避免誤送或提前標記完成。Issues 不直接啟動 Workflow。投遞失敗不撤銷已提交的關閉操作。

### 02 Trigger 歸屬

Trigger 屬於 Workflow 的版本化 `on`。既有 `workflow_dispatch` 保留，另可選 `milestone` 的 `types: [closed]`。以生效版本對應 GitHub 預設分支上的流程定義。M4 只接受指定庫及指定里程碑。按事件發生時有效的訂閱匹配，保存版本生效區間或等價快照。受理時若版本已變、停用或授權失效，留下原因，不以新設定補跑舊事件。

### 03 Repository Ownership 與執行身分

Workflow 隨 Repository 治理。個人庫由個人 Owner 授權，組織庫由具該庫自動寫入批准權者授權，受組織及企業政策約束。沿用現有有效權限機制，不新增 Actions 專用角色。

事件 Actor 是關閉者，Actions Bot 是自動執行主體和新單作者，Assignees 是負責人。人工操作另記配置者與授權者。平台須讓作者、權限判定、事件與稽核契約辨識 Bot，不偽造 User ID。Job 期間限制在當前庫、Run 及允許的操作，不保存人員憑證。手動模式維持原使用者授權。

M4 授權綁定 Owner、Repository 及版本，授權可撤銷。版本更換或庫轉移後須重批。寫入時重驗有效委派、資源政策、宣告權限與業務限制。關閉者的業務權限不會因此升級。其他長期委派與敏感操作核准仍在設計中。

### 04 雙層冪等

每庫以 Event ID 和 Workflow ID 限制一次受理，版本固定於 Run。投遞與重試共用原 Run。Issues 再以 Repository ID、檢查類型與 Milestone ID 原子去重。不同流程同時命中可各自留下紀錄，只有成功建立新單的流程套用人選與標籤。沿用既有單時保留人工修改，已結案則提示人工確認。

### 05 狀態轉換與重查

只在 open → closed 產生關閉事件。重複提交 closed 無新事件。重開後再次關閉產生新 Event ID。每次關閉有可區分的序號，寫入前核對序號及未結工作，避免延遲的舊事件處理下一次關閉。狀態已解除則略過，資料讀取失敗須明確失敗。

## 9. 組織與儲存庫角色、M5 指派

### P0～P4 的使用邊界

組織庫沿用第 7 節的共用治理契約。組織管理政策、批准單庫自動寫入、執行 Job、承接 Issue 是四種不同責任。Modify Admin Role 調整敏感操作限制。收緊政策後，在途 Run 也不得繞過限制。個人庫維持個人 Owner 授權。

### M5 Assignees

沿用 Issues 公開契約，在新建追蹤單時傳入已驗證的個人人選。配置及提交時都檢查資格。若指定人選失效，整筆新建失敗並提示修正。通知和 My Work 使用現有事件和查詢，不新增第二條發送路徑。指派不授予存取權。

參考 [Events](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#milestone)、[GITHUB_TOKEN](https://docs.github.com/en/actions/concepts/security/github_token)、[Organization roles](https://docs.github.com/en/organizations/managing-peoples-access-to-your-organization-with-roles/using-organization-roles)、[Repository roles](https://docs.github.com/en/enterprise-cloud@latest/organizations/managing-user-access-to-your-organizations-repositories/managing-repository-roles/repository-roles-for-an-organization)。

## 10. 文件生命週期

M0～M3 已交付。M4、M5 及共用治理擴充為待實作規格。其他示例和設計中政策不代表已交付。
