# web_app

以 [app-line-mini 的 f720026e](https://github.com/963sup/app-line-mini/tree/f720026ef422b2b0369676facdfeeb46093ec4e3) 為開發環境基準。沿用套件版本、鎖檔、工作區、Oxlint、Oxfmt 和官方技能。TanStack Start 首頁只用於驗證環境。未匯入原產品資料、登入流程、LINE 或 Telegram 服務及部署設定。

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
- pnpm analyze:knip 盤點未使用套件。保留來源完整依賴供後續開發，空白範例預期會列出未使用項目。
