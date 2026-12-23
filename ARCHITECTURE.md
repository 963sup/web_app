# 架構與責任

採模組化單體。先以一條可驗證的使用流程決定模組與交易邊界，避免預建空目錄。
讀寫用例可以共用 Firestore。需要不同查詢模型時才拆分。

## 現有執行路徑

首頁不依賴 Firebase。伺服器操作首次呼叫 getServices() 才讀取設定並建立具名 Admin App。
同一程序重用 Auth 與 Firestore。更換環境或專案需重啟程序。
初始化日誌只記錄時間、層級與事件。初始化成功不代表已有雲端存取權限。

| 位置 | 責任 |
| --- | --- |
| src/interfaces/routes | 路由、輸入轉換與呈現。透過伺服器處理函式呼叫用例 |
| src/composition/root.server.ts | 組裝伺服器依賴。未來將具體 Adapter 注入用例 |
| src/infrastructure | 設定、日誌與供應商連線。集合名稱與業務映射由使用它的 Context 管理 |

## 新增業務時

在 src/contexts 下依業務決策權建立 Context。以同一交易必須維護的規則決定聚合。
domain 只依賴本領域及純 shared。application 協調用例，透過 ports 取得外部能力。
adapters/outbound 實作持久化與供應商轉換。跨 Context 僅引用 contracts，
由組裝入口接線，不直接寫入其他 Context 的集合。共用型別需具備相同語意和變更理由。

## 驗證

dependency-cruiser 檢查來源相依方向和循環。Oxlint 限制外部 SDK 匯入。
Vitest 驗證設定與日誌，模擬器整合測試涵蓋管理端操作和匿名讀取拒絕。
Admin 讀寫前由用例驗證操作資格。不得將原始服務、憑證或例外回傳給用戶端。
