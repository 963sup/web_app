# Collaboration｜儲存庫角色與有效權限

設計稿 · P0 與 P4 的儲存庫責任。Partial。角色來源合併已有[整合案例](../../../tests/integration/roles.test.ts)。以下分期是設計範圍，不能據此推定每個設定頁與通道都已交付。

## 1. 邊界

每次授權回答同一個問題：這個主體現在能否對這個 Repository 執行指定操作？以固定 Repository ID 和當前 Ownership 判定。組織身分、全庫角色與政策由 [Organization](../organization/DESIGN.md) 提供。

個人庫維持 private，由個人 Owner 管理，協作者沿用現有直接授權。組織庫採下列六種角色。外部協作者依當前成員資格辨識，不享有組織成員基本權限。外部協作採單庫直接授權，企業來源另行驗證。

## 2. P0｜Repository roles

Organization → Settings → Access → Repository roles 顯示六種內建角色及能力。以下為產品對照。保留工作管理和業務寫入的差異，不增加 Git、推送或 Pull Request 功能。

| 角色     | 可執行操作                                                          | Actions                          |
| -------- | ------------------------------------------------------------------- | -------------------------------- |
| Read     | 查閱、提出 Issue、留言                                              | 查看可見的流程、Runs、Logs       |
| Triage   | Read 加分類、指派、關閉及重開 Issue                                 | 同 Read                          |
| Moderate | Triage 加編輯他人議題、審核內容、建立及編輯標籤與里程碑、關閉里程碑 | 同 Read，可觸發已授權的業務事件  |
| Write    | Triage 加業務寫入、編輯議題及既有里程碑操作                         | 建立、編輯、啟停、預覽及手動執行 |
| Maintain | Write 加維護議題及非敏感庫設定，例如說明                            | 同 Write                         |
| Admin    | Maintain 加管理存取及政策允許的敏感操作                             | 可在政策允許下批准或撤銷自動寫入 |

按操作判斷，禁止比較角色排序。Moderate 不取得 Write，Write 不因名稱而取得所有審核能力。未明列的新能力預設拒絕。敏感動作還須通過 P3。業務模組保留資料可見性、狀態與資格檢查。

## 3. 單庫分配與最小介面

Repository → Settings → Manage access 沿用現有協作者與 Team 清單。搜尋對象、選角色、確認範圍、儲存。每庫每個直接對象一筆分配。顯示有效能力及來源，繼承項目連回來源管理，不能在單庫移除全庫角色。

Owner 或已獲授權的庫 Admin 可管理單庫存取。禁止自行提權、越權轉授或改變 Ownership。授予 Admin 和移除高權限前顯示影響並再次確認。Repository roles 的基本角色連結及 Modify Admin Role 均前往 Member privileges。

手機使用既有清單和角色選單，桌面沿用設定頁。前端使用伺服器回傳的可用操作。權限詳情按需展開，不另建矩陣編輯器。

## 4. P4｜有效權限與稽核

1. 核對有效帳號、庫身分、當前 Owner 和封存狀態。區分個人與組織命名空間。封存僅允許獲授權查閱與明確允許的解除封存操作。
2. 收集適用來源：Owner、Base permissions、個人及 Team 的全庫角色、單庫直接授權、組織 Team、Enterprise Team 和 internal 可見性。
3. 只合併有效來源授予的操作，再套用 Enterprise、Organization、Repository 限制。internal 單獨最多提供 Read。企業關係須核對當前 affiliation revision。失效來源不得復活，必要政策無法確認時拒絕。
4. 由 collaboration/repository-access.ports 提供操作判定。管理者可查來源與限制，其他人只取得可見結果。寫入交易內重查，禁止信任前端角色、過期快取或歷史 Run。
5. 管理異動記錄操作者、對象、Repository ID、來源、前後差異、時間及結果。拒絕原因不得洩露隱藏資源。跨模組沿用平台稽核與請求識別。

例如某人透過品管部取得全庫 Moderate，另在甲案場直接取得 Write。甲案場合併兩者，乙案場只有 Moderate。撤銷甲案場 Write 後仍可管理里程碑，但失去 Workflow 編輯權。

## 5. Clean Break 與驗收

目前有效權限以 Read、Write、Admin 表示，直接授權僅接受 Read、Write。切換前逐庫比較新舊操作，特別核對 Read 開單及 Admin 委派。新增授權須確認，無法安全映射的資料阻止切換。保留有效關係與歷史，切換後移除舊的最高等級判斷，只留一條授權路徑。

- P0：逐一驗證六種角色的允許與拒絕。Triage 可指派但不能管理里程碑，Moderate 可關閉里程碑但不能手動執行，Maintain 不可自行授予 Admin。
- P4：驗證多來源撤銷、父子 Team、企業關係變更、外部協作者、改名、移轉及封存。移轉後重算新 Owner 範圍，舊全庫角色與自動寫入批准失效。
- 跨模組：直接呼叫 API 與畫面操作結果一致。合法關閉可觸發已批准的 Workflow，Actor 不因此取得 Bot 權限。指派不增加負責人的庫權限。

參考 [Repository roles](https://docs.github.com/en/organizations/managing-user-access-to-your-organizations-repositories/managing-repository-roles/repository-roles-for-an-organization) · [Actions](../automation/SPEC.md)

## 能力解析 · 取捨與反例

以操作能力傳遞結果，讓 Issues 可區分提出、分類和編輯。驗收同一人同時有直接與團隊授權，撤掉其中一項後只保留其餘有效能力。

[行為契約](SPEC.md)

## 操作介面

設定及存取變更交給 Query mutation 執行，不自動重送。確認內容與伺服器回應狀態分開管理。
