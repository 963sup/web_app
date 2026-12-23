# web_app

這個 TanStack Start 開發基座保留 LINE、Telegram、Firebase、shadcn、TanStack、Vitest 與 ast-grep。預裝 SDK 尚未連接正式服務。

## 初次使用

準備 Node.js 26.15.0。Firebase 模擬器另需 JDK 25。

```sh
npm install -g pnpm@12.29.0
pnpm install --frozen-lockfile
pnpm check
pnpm dev
```

依終端顯示的網址開啟首頁。可用 TANSTACK_DEVTOOLS=1 pnpm dev 開啟開發工具。首次建置產生路由與多語系檔案，請先建置再單獨執行型別檢查或單元測試。

## 驗證

- pnpm check 依序執行建置、型別、Lint、格式、相依邊界及 Vitest。
- pnpm exec playwright install --with-deps chromium 後執行 pnpm test:e2e。
- pnpm dev:firebase 啟動 demo-web-app，限本機使用。Auth 19099、Firestore 18080、Storage 19199、UI 14000。規則預設拒絕所有用戶端讀寫。
- pnpm analyze:knip 納入 pnpm check。knip.json 逐項列出預留套件與間接載入的工具，新增依賴仍需通過檢查。
- pnpm check:oracles 以隔離工作區執行 TanStack Oracle 規則。ESLint 的 TypeScript 解析器要求低於 6.1，因此只在此工具內使用 TypeScript 6。應用型別檢查維持 TypeScript 7。
- skills-lock.json 管理六項本地技能。TanStack 套件透過 pnpm-workspace.yaml 另外提供技能。

## 伺服器基礎設施

參閱 [架構與責任](ARCHITECTURE.md)。首頁無需設定 Firebase。
使用 JDK 25，先停止同一組連接埠上的模擬器，再執行以下任一指令。

```sh
pnpm firebase:exec 'pnpm test:integration'
pnpm firebase:exec 'pnpm dev'
```

腳本設定 WEB_APP_ENV=local 和 WEB_APP_FIREBASE_PROJECT=demo-web-app。
Firebase CLI 將模擬器位址傳給子程序。單獨啟動 dev:firebase 時，其他終端需自行設定上述值及
FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:19099、FIRESTORE_EMULATOR_HOST=127.0.0.1:18080。

部署時分別設定 WEB_APP_ENV 為 preview 或 production，以 WEB_APP_FIREBASE_PROJECT
指向各自獨立的 Firebase 專案。由執行環境提供 Application Default Credentials。
雲端不得設定模擬器位址。部署前由營運者核對專案與服務身分的對應關係。

## 架構與擴充

先讀 [六區責任與目錄樹](ARCHITECTURE.md) 和目標目錄的 AGENTS.md。
[架構設定](architecture.config.mjs) 管理合法位置、業務所有權和跨區相依。
執行 `pnpm check:architecture` 檢查邊界，執行 `pnpm test` 驗證請求與授權行為。

Platform 已提供請求契約、工作階段快照判定與授權閘門，尚未接上正式登入。
租戶隔離及共用執行機制只保留規範。新增業務時先實作第一條用例，再依需要分群。

## 相依治理

- `pnpm check:dependencies` 核對目錄、實際匯入、使用情況和架構文件的生成區。
- `pnpm architecture:sync` 在檢視跨區變更後更新 ARCHITECTURE.md 的原始碼方向圖與矩陣。
- `pnpm check:architecture` 另執行語法規則、獨立反例、矩陣和變異測試。提交前執行 `pnpm check`。

套件已安裝不代表所有區域可以匯入。新服務需明確指定其技術區與執行環境。
