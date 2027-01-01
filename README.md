# web_app

以 TanStack Start 和 Firebase 建置的協作平台，整合 Web、LINE 與 Telegram。團隊可以在儲存庫管理議題、討論和專案，在組織管理編制、薪酬、排班、請假、出勤、工時與結算。

[架構與權限](ARCHITECTURE.md) · [開發指引](AGENTS.md) · [環境變數範例](.env.example)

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
