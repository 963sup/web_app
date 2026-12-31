# web_app

基於 TanStack Start 的模組化單體開發基座，整合 LINE、Telegram、Firebase、shadcn/ui、TanStack、Vitest、Playwright 與 ast-grep。預裝 SDK 預設不連接正式服務。

> **AI Agent 與開發者導覽**：操作規範見 [`AGENTS.md`](AGENTS.md)，系統架構與業務邊界見 [`ARCHITECTURE.md`](ARCHITECTURE.md)，機器執行的路徑與相依白名單見 [`architecture.config.mjs`](architecture.config.mjs)。

[Workforce 組織職位與主職](src/modules/workforce/SPEC.md) 已接入組織的人力編制與成員分頁。Owner 可在表格建立與編輯職位、職系及職等，離開欄位即儲存。任免仍須確認。企業職位、代理與匯報關係另行規劃。

## 規格與設計導覽

[產品規格](SPEC.md) · [產品設計](DESIGN.md) · [七層功能分配](ARCHITECTURE.md#seven-scopes)

| 範圍 | 規格 | 設計 |
| --- | --- | --- |
| 入口與導覽 | [SPEC](src/interfaces/SPEC.md) | [DESIGN](src/interfaces/DESIGN.md) |
| 平台機制 | [SPEC](src/platform/SPEC.md) | [DESIGN](src/platform/DESIGN.md) |
| 技術服務 | [SPEC](src/infrastructure/SPEC.md) | [DESIGN](src/infrastructure/DESIGN.md) |
| 共用值 | — | [DESIGN](src/shared/DESIGN.md) |
| 驗收 | [SPEC](tests/SPEC.md) | [DESIGN](tests/DESIGN.md) |
| 工具鏈 | — | [DESIGN](tooling/DESIGN.md) |

各[業務模組](src/modules/)的 SPEC.md 定義行為，DESIGN.md 說明決策與取捨。草案不代表已啟用。

## 環境需求與初次使用

- **Node.js**：`26.15.0`（見 `.node-version`）
- **pnpm**：`12.29.0`
- **JDK**：`25`（僅執行 Firebase 本機模擬器時需要）

```sh
npm install -g pnpm@12.29.0
pnpm install --frozen-lockfile
pnpm check
pnpm dev
```

- 依終端顯示網址開啟首頁；需要開發工具時執行 `TANSTACK_DEVTOOLS=1 pnpm dev`。
- 首次建置會產生 `src/routeTree.gen.ts` 與 `src/interfaces/i18n/generated/*`；請先建置再單獨執行型別檢查或單元測試，且切勿手動編輯生成檔案。

## 常用驗證指令

| 指令 | 用途 |
| --- | --- |
| `pnpm check` | 依序執行 `build`、`typecheck`、`lint`、`format:check`、`check:architecture`、`test`、`analyze:knip` |
| `pnpm check:architecture` | 檢查路徑白名單、相依邊界、文件同步、Oxlint 架構規則 與 `tests/contracts/*.test.mjs` |
| `pnpm check:dependencies` | 核對目錄、實際匯入、使用情況與 `ARCHITECTURE.md` 生成區 |
| `pnpm architecture:sync` | 審查跨區變更後更新 `ARCHITECTURE.md` 的原始碼方向圖與相依矩陣 |
| `pnpm check:oracles` | 使用 Oxlint 檢查模組決策、服務綁定、Probe 與 Vitest 停用或聚焦測試，禁止以行內註解停用檢查。 |
| `pnpm test` | 執行 Vitest 單元、一般契約與 Oracle 測試 |
| `pnpm firebase:exec 'pnpm test:integration'` | 啟動本機模擬器執行整合測試 |
| `pnpm test:e2e` | 執行 Playwright 端對端測試（首次需先執行 `pnpm exec playwright install --with-deps chromium`） |
| `pnpm dev:firebase` | 啟動本機 `demo-web-app` 模擬器（Auth `19099`、Firestore `18080`、Storage `19199`、UI `14000`；規則預設拒絕所有用戶端讀寫） |
| `pnpm analyze:knip` | 檢查未使用檔案與依賴（已納入 `pnpm check`；`knip.json` 逐項列管預留套件與間接載入工具） |

- `skills-lock.json` 管理 6 項本地技能；TanStack 套件另透過 `pnpm-workspace.yaml` 提供技能。

## 伺服器基礎設施與模擬器

首頁匿名瀏覽無需設定 Firebase。需本機驗證 Firestore / Auth 時，先確認 JDK 25 已就緒且同組連接埠未殘留模擬器，再執行：

```sh
pnpm firebase:exec 'pnpm test:integration'
pnpm firebase:exec 'pnpm dev'
```

- 腳本自動設定 `WEB_APP_ENV=local` 與 `WEB_APP_FIREBASE_PROJECT=demo-web-app`，並由 Firebase CLI 傳入模擬器位址。
- 若單獨執行 `pnpm dev:firebase`，其他終端需自行設定上述兩個變數及 `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:19099`、`FIRESTORE_EMULATOR_HOST=127.0.0.1:18080`。
- 雲端部署時將 `WEB_APP_ENV` 設為 `preview` 或 `production`，以 `WEB_APP_FIREBASE_PROJECT` 指向獨立 Firebase 專案，由執行環境提供 Application Default Credentials，且**不得**設定模擬器位址。部署前請核對專案與服務身分的對應關係。

## 架構與相依治理

- 新增或修改任何模組前，先讀 [`ARCHITECTURE.md`](ARCHITECTURE.md) 與目標目錄的 `AGENTS.md`。
- [`architecture.config.mjs`](architecture.config.mjs) 統一管理合法路徑、9 個已啟用 Context 的所有權與跨區相依。
- 套件已安裝不代表所有區域可匯入；新服務須明確宣告技術區與執行環境，新增業務時 `domain/` 與 `application/` 維持扁平。

## 登入與入口設定

請使用獨立的測試或正式專案。所有機密僅置於伺服器環境；所有 `VITE_` 變數皆為公開建置設定。

| 入口 | 環境變數與必要設定 |
| --- | --- |
| 共用 | `WEB_APP_ORIGIN`（完整 HTTPS origin，不含尾斜線）、`WEB_APP_ENV`、`WEB_APP_FIREBASE_PROJECT`；非 WIF 環境使用 Admin 預設憑證 |
| Vercel 正式環境 | `WEB_APP_WIF_PROJECT_NUMBER`（Google Cloud 專案編號）；服務帳號除 Firestore 權限外，須具 `firebaseauth.users.get` 以檢查撤銷與停用 |
| Google | 啟用 Firebase Google 登入並授權網域；`VITE_FIREBASE_API_KEY`、`VITE_FIREBASE_AUTH_DOMAIN`、`VITE_FIREBASE_PROJECT` 須對應同一專案 |
| LINE | `VITE_LIFF_ID`、`WEB_APP_LINE_CHANNEL_ID`（啟用 `openid`）；Bot 與登入 Channel 須屬同一 LINE Provider |
| Telegram | `WEB_APP_TELEGRAM_BOT_TOKEN`，由官方 Mini App 啟動並保留 `tgWebAppData` |
| LINE Bot | Webhook `POST /api/hooks/line`，設定 `WEB_APP_LINE_CHANNEL_SECRET`、`WEB_APP_LINE_DESTINATION`、`WEB_APP_LINE_ACCESS_TOKEN` |
| Telegram Bot | Webhook `POST /api/hooks/telegram`，設定 `secret_token` 與 `WEB_APP_TELEGRAM_WEBHOOK_SECRET` 一致 |

- 首次註冊請於首頁勾選同意建立帳號；已綁定者直接登入。
- 跨裝置綁定：於未登入的新入口選「跨裝置綁定」取得短效碼，再到剛登入（5 分鐘內）的原帳號貼上本人取得的碼（切勿代輸他人碼）；完成後重新開啟新入口以新證明登入。
- `POST /api/identity` 僅接受指定來源的 JSON。外部證明 5 分鐘有效且拒絕重送；Session 有效 7 天，登出僅撤銷本裝置；停權於每次受保護操作重驗。
- 請在 Firestore 為 `sessions`、`links`、`proofs` 的 `expiresAt` 啟用 TTL 清理（存取判定不依賴背景清除時機）。正式上線前需逐一實測 Google 彈窗、LIFF、Telegram WebView 與雙平台 Bot。

## 功能導覽

### 帳號、組織與團隊

- **組織**：於「我的組織」輸入代號（1–39 英數字與中間單一連字號，不分大小寫，建立後不可改）與名稱，建立者自動為 Owner。
- **成員與邀請**：Owner 貼上已註冊帳號 ID 發送應用內邀請（有效 7 天，可於「已送出邀請」撤銷）；受邀者於「收到的邀請」接受或拒絕。
- **帳號安全**：「登入紀錄」可單筆或全部登出；解除綁定須於登入後 5 分鐘內完成且不可移除最後登入方式；停權／恢復僅限伺服器操作 `changeStatus`（唯一 Owner 停權前請先指派其他 Owner）。
- **組織團隊**：於選定組織按「組織團隊」按需載入。Owner 可建立頂層／子團隊、調整父節點及任免維護者；維護者僅能增減本團隊一般成員。僅無子團隊與直接成員的團隊可刪除；移出組織同步清除該組織所有直接團隊資格。

### 儲存庫與企業協作

- **儲存庫**：個人本人或組織 Owner 可建立（名稱 1–100 英數字、`.`、`_`、`-`，不分大小寫，不可為 `.` 或 `..`）。新儲存庫預設私人；個人儲存庫僅限私人。
- **授權**：支援直接授權帳號 ID 或同組織團隊（讀取／寫入，重複送出即更新）；多來源合併取最高權限。直接分享給非組織成員即為外部協作者，不授予組織資格。
- **企業與跨組織**：企業建立者為唯一企業 Owner（企業與企業團隊代號為 1–39 英數字與中間單一連字號）。組織 Owner 申請歸屬、企業 Owner 核准；任一方 Owner 可取消或解除。
- **企業內部與跨組織授權**：組織 Owner 可開放儲存庫為 `Internal`（同企業組織成員讀取）或授權企業團隊讀取／寫入。解除歸屬後重新加入須重設 `Internal`、企業團隊資格與相關授權。

### 議題、討論與規劃專案

- **議題（Issues）**：於儲存庫頁（`/$owner/$repo/issues`）建立、檢視、留言、編輯與開關議題（`#1, #2, #3` 單調遞增不重用）。具儲存庫讀權可檢視與留言；建立、編輯與變更狀態需寫入或管理權。
- **討論（Discussions）**：於儲存庫頁（`/$owner/$repo/discussions`）發起討論與回覆，支援 `general`、`qna`、`ideas`、`announcements` 四分類、鎖定討論與 Q&A 最佳解答。公告分類與鎖定管理需寫入或管理權。
- **規劃專案（Projects）**：於個人（`/users/$owner/projects/$number`）或組織（`/orgs/$org/projects/$number`）管理編號專案，追蹤草稿項目或關聯儲存庫議題（`todo` / `in_progress` / `done`）。關聯議題採雙重授權，無權讀取來源儲存庫者僅見遮罩項目，避免私人議題外洩。

### Bot 私訊與群組指令

Bot 權限一律依發言者已綁定的個人帳號即時驗證。於 LINE 或 Telegram 輸入 `指令` 查看完整列表：

- **1:1 私訊**：
  - 帳號：`註冊 [代號]`、`/me`
  - 議題：`owner/repo#編號`、`issues owner/repo`、`開單 owner/repo 標題`、`留言 / 結案 / 重開 owner/repo#編號`
  - 討論：`討論清單 owner/repo`、`討論 owner/repo#編號`、`發起討論 owner/repo 標題`、`回覆 owner/repo#編號 內容`
  - 專案：`專案 owner#編號 加入 owner/repo#編號`、`專案 owner#編號 草稿 標題`
- **群組聊天室（需 `@Bot`）**：
  - 槽位綁定：`綁定 owner/repo | owner#P | orgs/組織 | orgs/組織/teams/團隊 | enterprises/企業 | enterprises/企業/teams/團隊`、`綁定`（查看）、`解除綁定 [repo|project|team|org|enterprise|全部]`
  - 綁定儲存庫／專案後，可省略前綴直接操作議題、討論與專案；註冊、個人狀態與非公開詳情一律限制於 1:1 私訊。

### 財務、出勤、薪酬與結算（Finance / Attendance / Compensation / Payroll）

原 `operations` 已依單一決策所有權拆分為四個獨立 Bounded Contexts，保留既有 `operations*` Firestore Collection 與 `settlement-${attendanceId}` 交易識別相容性：

- **Finance**（[`src/modules/finance/SPEC.md`](src/modules/finance/SPEC.md)）：唯一擁有平台／企業／組織／帳號錢包（`operationsWallets`）、不可變交易紀錄（`operationsTransactions`）與保留型預算配置；貢獻值發行限受信任伺服器入口並依 `WEB_APP_CONTRIBUTION_ISSUER_ACCOUNT_ID` 驗證。
- **Attendance**（[`src/modules/attendance/SPEC.md`](src/modules/attendance/SPEC.md)）：有效成員於具寫入或管理權的組織儲存庫打卡（`clockIn`）、跨儲存庫切換工時段（`transferAttendance`）與簽退（`clockOut`）。組織 Owner 可依儲存庫設定定位政策（`unrestricted`、`location_required`、`geofence_required`），每次出勤紀錄對應定位驗證證據。
- **Compensation**（[`src/modules/compensation/SPEC.md`](src/modules/compensation/SPEC.md)）：組織 Owner 在人力編制的薪資矩陣管理職等制或職系 × 職等薪資帶（`minimum <= midpoint <= maximum`），版本提案與個人薪酬提案須由另一名獨立組織 Owner 核准或駁回並填寫理由。
- **Payroll**（[`src/modules/payroll/SPEC.md`](src/modules/payroll/SPEC.md)）：透過公開 Ports 讀取已完成出勤與區間薪酬提案結算，經另一名獨立組織 Owner 核准後於同一交易內經由 Finance 轉帳給付至成員個人錢包。
- **Documents**（[`src/modules/documents/SPEC.md`](src/modules/documents/SPEC.md)）：於組織頁 `文件` 分區（`/$owner?section=documents`）管理組織範圍的 Markdown 文件與不可變單調整數版本（`v1, v2, ...`）；組織 Owner 建立與修改（樂觀版號衝突保留草稿），有效組織成員可唯讀檢視與查閱歷史版本。

### AI 助手（/ai）

使用 Node 26.15.0 與 pnpm 12.29.0。複製 .env.example 為 .env 後，配置既有 Firebase 本機環境、WEB_APP_ORIGIN=https://localhost:5173，以及 repo 外的 localhost TLS 憑證與私鑰路徑 DEV_TLS_CERT、DEV_TLS_KEY。請勿提交私鑰。先啟動 pnpm dev:firebase，再用 pnpm dev:ai 啟動 HTTPS。既有工作區登入與同源檢查仍適用。

- 預設 OpenAI，外部請求關閉且預算為零。未啟用時，通過登入驗證的有效問題會收到 503。離線示範可執行 AI_PROVIDER=mock VITE_AI_DEVTOOLS=true pnpm dev:ai，僅供 local，保持 AI_ALLOW_EXTERNAL_CALLS=false。Devtools 可能顯示對話，請使用測試資料。
- 真實推論須先確認 API 組織、贈送額度、付費餘額與自動儲值。僅在接受費用風險後於伺服器設定 WEB_APP_OPENAI_API_KEY、AI_ALLOW_EXTERNAL_CALLS=true 及正數日月預算。不要使用 VITE_ 前綴存放金鑰。變更後重啟。
- 每人每分鐘最多 6 次。只送最後一則純文字（最多 4096 bytes），最多 512 輸出 tokens，無工具或 SDK 自動重試。全站以 UTC 日及月為單位，在 Firestore aiReservations 交易中每次預扣 5 美分，失敗也保留。每日上限 2.50 美元，每月上限 80 美元。此值是內部請求配額，不代表實際帳單，亦無法偵測其他程式使用的額度。重設模擬器會清除配額資料。
- 離線測試可用 pnpm exec vitest run tests/oracles/ai.test.ts、pnpm firebase:exec 'pnpm exec vitest run tests/integration/ai.test.ts'、pnpm test:e2e tests/e2e/ai.spec.ts。Intent 指令為 pnpm exec intent load @tanstack/ai#ai-core。

#### 情境草稿與人工審閱

登入後選擇通知摘要、議題整理、任務拆解、專案風險、審批輔助或跨資源搜尋。專案使用「代號#編號」，企業歸屬審查限企業管理員。預覽會讀取授權資料，使用本機規則產生可編輯的有限樣本，不呼叫模型。送出前請移除敏感資訊。送出僅請求文字建議，核准與狀態變更仍經原業務流程。

#### 同步與部署

- 收藏與儲存的搜尋條件由 Firestore 依帳號保存，最多 20 筆。首頁「編輯收藏」可排序或移除。重新開啟、切回視窗或恢復連線時更新。最近瀏覽僅在本次登入期間保留。舊裝置未上傳的收藏不會自動匯入。
- 上線前先檢查目標專案現有索引，保留其他索引，建立 firestore.indexes.json 所列的 notifications 複合索引並等候就緒，然後才發布應用程式。模擬器通過無法證明正式索引已就緒。
- 收件匣按 updatedAt 降序與 id 升序翻頁，條件變更從第一頁開始。每次請求重新驗證存取權。未讀總數仍需讀取未讀集合，稀疏搜尋可能掃描多頁。
- pnpm agent focus notification 會列出原生 AST 宣告、候選測試與 Intent 摘要。建置、型別檢查與瀏覽器測試依序執行，避免同時寫入翻譯產物。

[薪資矩陣規格](src/modules/compensation/SPEC.md#salary-matrix) 涵蓋職系、雙軌、版本核准和舊制相容性。

## 如何判讀文件

先讀 [產品行為](SPEC.md)，再查 [設計理由](DESIGN.md)、[權責](ARCHITECTURE.md) 與模組規格。Implemented 表示已有實作，Partial 表示只有部分能力，Proposed 是草案，Deferred 是延後，Deprecated 僅供遷移。階段編號本身不代表交付狀態。

驗證另計。Verified 限於已通過測試實際斷言的情境，Unverified 表示證據不足，Not Applicable 用於尚未實作的草案。參見[驗證索引](tests/DESIGN.md)。
