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
