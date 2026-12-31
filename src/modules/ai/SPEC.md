# AI Assistant 規格

本模組擁有單輪 AI 草稿整理與對話介面呈現，不擁有 Firestore 業務集合。供應商連線與配額帳本由 `infrastructure/firebase/ai-usage.server.ts` 及 `interfaces/web/ai.server.ts` 持有。

## 核心規則

- 每次只處理當前問題，使用者送出前 MUST 先預覽並確認內容。
- 提示詞上限為 1024 字元；超長或回覆未完成時 MUST 顯示明確警告。
- `presentation/` 不得匯入 `@tanstack/ai-react` 或任何供應商 SDK，統一由路由注入傳輸回呼。

## [七層功能分配](../../../ARCHITECTURE.md#seven-scopes)

對話與草稿為個人操作。由入口載入已授權預覽。未來團隊情境或企業政策不能替代來源資源授權，也不讓草稿直接執行業務操作。
