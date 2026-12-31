# 測試分層設計

[驗收規格](SPEC.md) · [測試區契約](AGENTS.md)

| 套件        | 要回答的問題                   | 隔離策略                                  |
| ----------- | ------------------------------ | ----------------------------------------- |
| unit        | 已知輸入如何轉換               | 固定時間、識別與輸入值                    |
| contracts   | 路徑、依賴及消費者契約是否合法 | 以獨立允許與拒絕案例核對，不能只重讀設定  |
| oracles     | 哪些輸入會破壞業務不變量       | 使用獨立預期值、邊界及可重播反例          |
| integration | 真正提交後有哪些事實           | Firebase Emulator，提交後重新讀取兩端資料 |
| e2e         | 使用者能完成何種旅程           | 從公開頁面操作，分開驗證桌面與小螢幕      |

## 以並行付款為例

先在純邏輯層驗證工時與取整。整合層用同一結算識別並行發起付款，查交易筆數、兩端餘額和付款引用。另在提交前中止並驗證回滾。瀏覽器只確認使用者看得到正確結果及可行的下一步，不能用按鈕禁用證明交易安全。

## 回歸定位

失敗時保留最小輸入、測試名稱及可重播種子，先在最小相關層重現，再跑完整閘門。禁止以正式資料或外部付費請求取代測試環境。執行順序見[工具鏈設計](../tooling/DESIGN.md)。

## 高風險規格追溯

以下連結指向現有案例。Verified 的範圍只限於當次成功執行且下列欄位列明的斷言，不涵蓋整份規格。

| 契約           | 實作                                                                                      | 既有測試可驗證的結果                                       |
| -------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| SYS-01         | [身分交換](../src/modules/identity/application/identity-exchange.commands.ts)             | [首次登入、重用、停權拒絕](oracles/identity.test.ts)       |
| SYS-05         | [有效存取](../src/modules/collaboration/application/collaboration-repository.queries.ts)  | [直接、全庫、父團隊與政策來源](integration/roles.test.ts)  |
| SYS-06         | [隸屬](../src/modules/enterprise/application/enterprise-enterprise.commands.ts)           | [撤回與重入](integration/enterprise.test.ts)               |
| FIN-01         | [錢包](../src/modules/finance/application/finance-wallet.services.ts)                     | [預算並行保留與支用重播](integration/wallet.test.ts)       |
| SYS-08、PAY-03 | [付款](../src/modules/payroll/application/payroll-settlement.services.ts)                 | [回滾兩端錢包與並行付款](integration/payroll.test.ts)      |
| ATT-01         | [出勤](../src/modules/attendance/application/attendance-record.services.ts)               | [跨組織唯一性與區段原子性](integration/attendance.test.ts) |
| DOC-01         | [追加版本](../src/modules/documents/application/documents-document.commands.ts)           | [並行更新保留歷史](integration/documents.test.ts)          |
| SYS-11         | [通知](../src/modules/notifications/application/notifications-activity.event-handlers.ts) | [收件人資格及訂閱優先序](oracles/notifications.test.ts)    |

[錢包](integration/wallet.test.ts) 覆蓋撤權後重播。[Outbox](unit/platform-foundations.test.ts) 模擬外部成功後確認失敗及同識別重送，尚未驗證實際供應商。[組織主職](integration/positions.test.ts) 覆蓋任職競爭與資格失效，企業階段尚未啟用。

## 人力編制

positions.test.ts 以兩個組織與舊格式職等文件驗證識別及權限。governance.test.ts 以獨立核准驗證薪資帶回讀。workforce.spec.ts 模擬 API，操作職系、職等、新增職位與指派主職。

positions.test.ts 透過模擬器對同一舊職等並行改名，驗證只提交一次。工作區測試比對職系與職等的稽核目標及版本。workforce.spec.ts 以模擬回應製造編輯衝突，檢查使用者確認前不覆寫。

沿用 governance.test.ts 的雙 Owner 情境測試核准交易，workforce.spec.ts 驗證選格提案及個人核薪的請求欄位。沿用既有競爭版本神諭。
