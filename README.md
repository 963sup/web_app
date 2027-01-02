# web_app

以 TanStack Start 和 Firebase 建置的協作平台，整合 Web、LINE 與 Telegram。團隊可以在儲存庫管理議題、討論和專案，在組織管理編制、薪酬、排班、請假、出勤、工時與結算。

[架構與權限](ARCHITECTURE.md) · [開發指引](AGENTS.md) · [環境變數範例](.env.example)

## 技術棧

下表涵蓋 [package.json](package.json) 的直接依賴。版本範圍以該檔為準，實際解析版本見 [pnpm-lock.yaml](pnpm-lock.yaml)。套件名稱連到官方文件、原始碼或發布頁。

「使用中」有程式或樣式引用，「條件啟用」取決於環境，「工具」用於建置、設定或測試。「僅宣告」表示本次靜態盤點未找到直接使用點，仍可能透過外掛間接使用。這些狀態不代表線上服務已開通。

### shadcn/ui 與設計基礎

[components.json](components.json) 指定 Base UI、`base-nova`、Neutral、Lucide 與 CSS 變數。[全域樣式](src/interfaces/styles/globals.css) 定義主題，[本地元件](src/interfaces/shadcn) 由專案維護。以下按用途列出與 [官方目錄](https://ui.shadcn.com/docs/components) 同名的 11 個元件。

- 輸入與操作用 Button、Checkbox、Input、Label、Native Select、Textarea。
- 身分與內容用 Avatar、Card、Separator。導覽列由 TanStack Router 的 Link 搭配本地 MenuRow 組成。
- 側邊詳情用 Sheet，表格標記用 Table。需要欄列模型時再搭配 TanStack Table。

| 套件 | 採用狀態 | 用途與範圍 |
| --- | --- | --- |
| [shadcn](https://ui.shadcn.com/docs/cli) | 使用中 | 管理本地元件來源並提供全域樣式 |
| [@base-ui/react](https://base-ui.com/react) | 使用中 | 按鈕、核取方塊、頭像及側欄的底層互動 |
| [@shadcn/react](https://ui.shadcn.com/docs) | 僅宣告 | React 輔助套件，與本地元件分開計算 |
| [tailwindcss](https://tailwindcss.com/docs) | 使用中 | 以工具類別和主題變數控制版面與視覺 |
| [@tailwindcss/vite](https://tailwindcss.com/docs/installation/using-vite) | 工具 | 在 Vite 建置時產生樣式 |
| [class-variance-authority](https://cva.style/docs) | 使用中 | 定義元件外觀與尺寸變體 |
| [cn](https://www.npmjs.com/package/cn) | 使用中 | 從共用 utils 匯出 cn 組合 CSS 類別 |
| [tw-animate-css](https://github.com/Wombosvideo/tw-animate-css) | 使用中 | 提供進出場動畫類別 |
| [lucide-react](https://lucide.dev/guide/packages/lucide-react) | 使用中 | 提供介面圖示 |
| [@fontsource-variable/geist](https://fontsource.org/fonts/geist) | 使用中 | 全域載入 Geist 可變字型 |

### TanStack 應用與資料

從 [Web 路由](src/interfaces/routes) 追蹤頁面入口。以議題列表為例，Router 決定所在頁面，Query 取得資料，[議題元件](src/modules/issues/presentation/issues-list.components.tsx) 處理輸入與快捷鍵。另見 [文件面板](src/modules/documents/presentation/documents-panel.components.tsx) 的表單與表格整合。

| 套件 | 採用狀態 | 用途與範圍 |
| --- | --- | --- |
| [@tanstack/react-start](https://tanstack.com/start/latest) | 使用中 | 透過 Vite 整合全端建置、伺服器渲染及請求處理 |
| [@tanstack/react-router](https://tanstack.com/router/latest) | 使用中 | 檔案路由、巢狀版面、導覽與網址查詢參數 |
| [@tanstack/react-query](https://tanstack.com/query/latest) | 使用中 | 管理查詢快取、逐頁載入及寫入後的資料更新 |
| [@tanstack/react-form](https://tanstack.com/form/latest) | 使用中 | 議題與文件編輯用 useForm 管理欄位和送出 |
| [@tanstack/react-table](https://tanstack.com/table/latest) | 使用中 | 文件與組織治理用表格模型組織欄列，畫面由 React 渲染 |
| [@tanstack/react-hotkeys](https://tanstack.com/hotkeys/latest) | 使用中 | 議題與討論列表以 useHotkey 綁定快捷鍵 |
| [@tanstack/react-pacer](https://tanstack.com/pacer/latest) | 使用中 | 議題與討論列表延遲套用快速變動的輸入值 |
| [@tanstack/react-virtual](https://tanstack.com/virtual/latest) | 僅宣告 | 可只渲染長列表中可見的項目 |
| [@tanstack/react-store](https://tanstack.com/store/latest) | 僅宣告 | 可共享客戶端狀態，Form 匯出的 useStore 不計入直接使用 |
| [@tanstack/react-db](https://tanstack.com/db/latest) | 僅宣告 | 可建立反應式集合及即時查詢 |
| [@tanstack/charts](https://www.npmjs.com/package/@tanstack/charts) | 僅宣告 | 可繪製統計圖，未確認報表使用 |

### TanStack AI 與內容

| 套件 | 採用狀態 | 用途與範圍 |
| --- | --- | --- |
| [@tanstack/ai](https://tanstack.com/ai/latest) | 使用中 | 伺服器執行 chat 並將事件轉為 SSE 串流 |
| [@tanstack/ai-openai](https://tanstack.com/ai/latest) | 條件啟用 | 在 OpenAI 模式建立模型介接器，離線示範用 mock |
| [@tanstack/ai-react](https://tanstack.com/ai/latest) | 使用中 | 以 useChat 接收串流並維護對話狀態 |
| [@tanstack/markdown](https://www.npmjs.com/package/@tanstack/markdown) | 使用中 | 共用 Markdown 元件將文字渲染為 React 內容 |
| [@tanstack/highlight](https://www.npmjs.com/package/@tanstack/highlight) | 使用中 | 為 Markdown 程式碼區塊加上語法色彩 |

### TanStack 開發工具

| 套件 | 採用狀態 | 用途與範圍 |
| --- | --- | --- |
| [@tanstack/devtools-vite](https://tanstack.com/devtools/latest) | 條件啟用 | 依開發設定啟用 Vite 診斷外掛 |
| [@tanstack/react-devtools](https://tanstack.com/devtools/latest) | 條件啟用 | 動態載入 React 開發工具容器 |
| [@tanstack/react-ai-devtools](https://tanstack.com/ai/latest) | 條件啟用 | 開發模式載入 AI 診斷面板 |
| [@tanstack/react-query-devtools](https://tanstack.com/query/latest) | 僅宣告 | 可檢視查詢快取與請求狀態 |
| [@tanstack/react-router-devtools](https://tanstack.com/router/latest) | 僅宣告 | 可檢視路由匹配與載入狀態 |
| [@tanstack/cli](https://www.npmjs.com/package/@tanstack/cli) | 僅宣告 | 可從命令列管理 TanStack 專案 |
| [@tanstack/router-cli](https://tanstack.com/router/latest) | 僅宣告 | 可獨立產生路由樹，日常建置走 Start |
| [@tanstack/intent](https://www.npmjs.com/package/@tanstack/intent) | 工具 | 依專案設定提供 Agent 所需的套件指引 |
| [@tanstack/oracles](https://www.npmjs.com/package/@tanstack/oracles) | 工具 | 供 Agent 依測試階段選取驗證指引 |
| [@tanstack/oxfmt-config](https://www.npmjs.com/package/@tanstack/oxfmt-config) | 工具 | 共用 Oxfmt 格式設定 |
| [@tanstack/oxlint-config](https://www.npmjs.com/package/@tanstack/oxlint-config) | 工具 | 共用 Oxlint 檢查設定 |

### 執行環境、建置與多語系

[Node.js](https://nodejs.org/docs/latest/api/) 執行開發腳本，版本見 [.node-version](.node-version)。[pnpm](https://pnpm.io/) 安裝依賴並執行工作流程。建置組裝見 [vite.config.ts](vite.config.ts)。

| 套件 | 採用狀態 | 用途與範圍 |
| --- | --- | --- |
| [react](https://react.dev/learn) | 使用中 | 建構畫面、組合元件和管理局部狀態 |
| [react-dom](https://react.dev/reference/react-dom) | 使用中 | 支援 React 網頁渲染與 hydration |
| [typescript](https://www.typescriptlang.org/docs/) | 工具 | 靜態型別與 tsc 檢查 |
| [vite](https://vite.dev/guide/) | 工具 | 啟動開發伺服器、整合外掛與建置 |
| [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react) | 工具 | Vite 的 React 轉譯與開發熱更新 |
| [nitro](https://nitro.build/) | 條件啟用 | 偵測 VERCEL 環境時套用部署預設 |
| [@inlang/paraglide-js](https://inlang.com/m/gerre34r/library-inlang-paraglideJs) | 工具 | 將翻譯訊息編譯成可匯入的函式 |
| [@inlang/plugin-message-format](https://inlang.com/m/reootnfj/plugin-inlang-messageFormat) | 工具 | 解析翻譯訊息檔 |
| [@types/node](https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/node) | 工具 | Node.js 執行環境型別 |
| [@types/react](https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/react) | 工具 | React 元件與 Hooks 型別 |
| [@types/react-dom](https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/react-dom) | 工具 | React DOM 型別 |

### 身分、資料與通道

| 套件 | 採用狀態 | 用途與範圍 |
| --- | --- | --- |
| [firebase](https://firebase.google.com/docs/auth/web/start) | 使用中 | 瀏覽器端 Firebase 初始化與登入 |
| [firebase-admin](https://firebase.google.com/docs/admin/setup) | 使用中 | 伺服器驗證身分並存取 Firestore 文件與交易 |
| [@vercel/oidc](https://vercel.com/docs/oidc) | 條件啟用 | 取得部署環境的工作負載身分權杖 |
| [google-auth-library](https://cloud.google.com/nodejs/docs/reference/google-auth-library/latest) | 使用中 | Google Cloud 憑證與身分交換 |
| [@line/bot-sdk](https://developers.line.biz/en/docs/messaging-api/) | 使用中 | 處理 LINE Bot 事件及回覆 |
| [@line/liff](https://developers.line.biz/en/docs/liff/) | 使用中 | 串接 LINE 內嵌網頁與登入環境 |
| [@line/liff-mock](https://developers.line.biz/en/docs/liff/) | 僅宣告 | 可模擬 LIFF 環境 |
| [grammy](https://grammy.dev/) | 使用中 | Telegram Bot 訊息與指令處理 |

### 測試與品質檢查

[GitHub Actions](https://docs.github.com/actions) 執行 [CI 工作流程](.github/workflows)。本機驗證指令見下方「驗證變更」。

| 套件 | 採用狀態 | 用途與範圍 |
| --- | --- | --- |
| [vitest](https://vitest.dev/guide/) | 工具 | 執行單元、契約與整合測試 |
| [@vitest/coverage-v8](https://vitest.dev/guide/coverage) | 僅宣告 | 可收集 V8 覆蓋率，預設測試指令未開啟 |
| [fast-check](https://fast-check.dev/docs/) | 工具 | 產生測試資料驗證預算及平台規則 |
| [@playwright/test](https://playwright.dev/docs/intro) | 工具 | 以瀏覽器測試端到端操作 |
| [firebase-tools](https://firebase.google.com/docs/emulator-suite) | 工具 | 啟停本機模擬器供開發與整合測試 |
| [@ast-grep/cli](https://ast-grep.github.io/) | 工具 | 以語法樹搜尋程式碼及檢查架構 |
| [dependency-cruiser](https://github.com/sverweij/dependency-cruiser) | 工具 | 檢查模組依賴方向和公開入口 |
| [knip](https://knip.dev/) | 工具 | 掃描未使用的檔案、匯出與依賴 |
| [oxfmt](https://oxc.rs/docs/guide/usage/formatter) | 工具 | 格式檢查及自動排版 |
| [oxlint](https://oxc.rs/docs/guide/usage/linter) | 工具 | 型別感知檢查及架構規則 |
| [oxlint-tsgolint](https://oxc.rs/docs/guide/usage/linter/type-aware) | 工具 | 支援 Oxlint 的 --type-aware 模式 |

## 本機啟動

使用 [.node-version](.node-version) 指定的 Node.js。以下指令會安裝 [package.json](package.json) 鎖定的 pnpm 版本。

```sh
npm install -g "$(node -p 'require("./package.json").packageManager')"
pnpm install --frozen-lockfile
pnpm dev
```

開啟 [localhost:3000](http://localhost:3000)。匿名瀏覽不需要 Firebase。首次單獨執行型別檢查或測試前，先用 `pnpm build` 產生路由和翻譯檔。

## 依需求啟動服務

- **登入與資料**　安裝 JDK 25，改用 `pnpm firebase:exec 'pnpm dev'`。腳本會使用本機專案 `demo-web-app`，結束時關閉模擬器。連接埠見 [firebase.json](firebase.json)。
- **Bot**　在 LINE 或 Telegram 私訊輸入「指令」。群組操作需標註 Bot，註冊與非公開詳情請使用私訊。
- **AI 離線示範**　參照 [.env.example](.env.example) 設定 `WEB_APP_ORIGIN=https://localhost:5173`、`DEV_TLS_CERT`、`DEV_TLS_KEY`。憑證與私鑰放在儲存庫外。執行 `AI_PROVIDER=mock AI_ALLOW_EXTERNAL_CALLS=false pnpm firebase:exec 'pnpm dev:ai'`，登入後開啟 `/ai`。

## 驗證變更

| 目的 | 指令 |
| --- | --- |
| 定位符號與測試，重構加 `--task=refactor`，查圖加 `--task=impact`（放在符號前） | `pnpm agent focus parseBotCommand` |
| 打包完整頂層宣告，省略符號時使用 Repomix 壓縮檔案（預設 4096 tokens） | `pnpm agent pack --budget=4096 --symbol=parseBotCommand src/interfaces/messaging/bot-command.server.ts` |
| Graphify 全庫排序（需安裝 Graphify CLI，可追加完整來源路徑） | `pnpm agent metrics --graph` |
| AST 熱點、重複函式、跨模組依賴 | `pnpm agent metrics` |
| 檢查複雜度基準（CI 同步執行） | `pnpm agent metrics --check` |
| Knip 與語意引用交叉檢查 | `pnpm agent unused` |
| 限制語意查詢輸出並量測直接影響 | `pnpm agent focus --task=refactor --budget=512 executeBotMessage` |
| 本機依變更檢查，輸入相同可重用上次結果 | `pnpm agent verify` |
| 建置、靜態檢查、架構與單元測試 | `pnpm check` |
| Firebase 整合測試 | `pnpm firebase:exec 'pnpm test:integration'` |
| 瀏覽器測試 | `pnpm test:e2e` |
| 完整驗證 | `pnpm agent full` |

只修改模組原始碼時，以 Vitest 相依圖選取相關測試。本機修改整合或瀏覽器測試時，`verify` 會選取對應測試檔。CI 與 `full` 一律完整執行。首次跑瀏覽器測試前執行 `pnpm exec playwright install --with-deps chromium`。完整指令見 [package.json](package.json)。

## 部署前檢查

1. 預覽與正式環境使用不同的 Firebase 專案。核對 `WEB_APP_ENV`、`WEB_APP_FIREBASE_PROJECT`、執行身分及無尾斜線的 HTTPS `WEB_APP_ORIGIN`。移除模擬器位址。所有 `VITE_` 值都會公開。
2. 使用應用程式預設憑證或 Vercel 工作負載身分。後者需設定 `WEB_APP_WIF_PROJECT_NUMBER`。服務帳號需有 Firestore 權限及 `firebaseauth.users.get`。
3. 部署 [Firestore 索引](firestore.indexes.json) 並確認就緒。為 `sessions`、`links`、`proofs` 的 `expiresAt` 設定 TTL。
4. 僅在確認費用與日、月預算後啟用外部 AI。金鑰只放伺服器，站內配額無法限制供應商帳單。

| 入口 | 上線前確認 |
| --- | --- |
| Google | 啟用 Firebase Google 登入並授權網域，前後端指向同一專案。 |
| LINE | LIFF 啟用 `openid`，登入與 Bot 共用 Provider。Webhook 使用 `POST /api/hooks/line`。 |
| Telegram | 從官方 Mini App 啟動並保留 `tgWebAppData`。Webhook 使用 `POST /api/hooks/telegram`，核對 `secret_token`。 |

### 複雜度基準

`pnpm agent metrics` 分析 src 中非產生的 TS 與 TSX。分支計入 if、case、三元運算、catch 和迴圈，巢狀函式各自計算。跨模組邊只計相對與 @/ 靜態匯入及再匯出。focus 的影響範圍只計直接語意引用檔案，包含測試，不推算執行期呼叫。

CI 比較每檔排序後的分支數（至少 20）和函式主體行數（超過 300），以及逐字相同且超過 85 字元的重複主體。新增超標項目或既有峰值增加時失敗。先查報告，優先簡化。經審查需要調整時，使用 `node scripts/agent.mjs metrics --baseline` 產生候選 JSON，檢視差異後才更新 `tooling/complexity.json`。CI 不回寫。

focus 和 pack 預設最多輸出 4096 個 o200k_base tokens，超出時回報需要的預算。Knip 匯出候選會逐一執行 focus，無法解析時仍須人工確認，不會自動刪除。

`pnpm agent metrics --graph` 執行一次 `graphify update .`，依完整路徑合併 Native AST 熱點和圖譜。預設列出檔案覆蓋數，按熱點數、檔案節點連線數排序顯示前 20 個檔案。指定路徑時只列該批檔案，缺少節點時報錯。鄰接檔案數僅計 EXTRACTED 跨檔連線，含符號連線，雙向去重。圖譜用於定位，引用方向請以 focus 的語意查詢核對。CI 只用 Native AST 檢查基準，無須安裝 Graphify。
