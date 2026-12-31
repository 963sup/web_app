# 薪酬版本｜核准兩次檢查

現行設計 · [程式入口](application/compensation-record.services.ts) · [行為規格](SPEC.md) · [所有權契約](AGENTS.md)

## 資料流與決策點

職等與薪資帶按組織管理，每小時 Contribution 為單位。帶寬變更須由另一位 Owner 核對 baseVersionId 與理由。個人提案綁定組織、帳號、資格版本、職等與薪資帶版本，核准時重查生效時間與版本。

## 一致性與邊界

resolveForWindow 為 Payroll 選擇起點已生效且整段適用的核准費率。區間內變價時回傳 null。職等由 Workforce 的 GradeReader 提供。提案及薪資帶核准在同一交易按組織與職等 ID 查詢，找不到或已停用時拒絕。薪酬模組沒有建等命令及職等集合存取權。行內修改職等後重新讀取目錄，以新排序比較相鄰職等，沿用原 jobGradeId 與薪資帶版本。

## 選帶與模式切換

操作入口提供 Owner 專屬的薪資矩陣。TanStack Table 從職等、職系組合欄列，依穩定 ID 索引核准格。TanStack Form 管理格內提案，Query 在審核後同步重讀薪酬及編制。數值須明確送審，切換檢視不寫入。

職等制沿用 operationsSalaryBands 的 org:encodedGrade 鍵。職系制在末尾加入冒號及編碼後的 familyId。兩者不碰撞。operationsSalaryBandVersions 保存提案、核准與原格版本。切換提案以 activateFrom 保存當時模式版本，空字串代表尚未有政策文件。operationsSalaryPolicies 每個已切換組織只存生效模式及啟用它的核准版本 ID。格、版本、政策與稽核在同一交易寫入，不另建矩陣集合。

## 任職推導與快照

Compensation 透過 workforce/grade.ports 的 JobReader 查主職，GradeReader 驗職等、職系及切換所需的職位範圍。工作區只組合授權後的資料。核薪時依生效模式精確選帶，提案及核准共用同一解析流程。個人薪酬保存 basis 和 band 快照。舊核准資料缺 basis 仍可供既有 Payroll 解析，未決舊案不允許補猜歷史任職。

## 驗證重點

兩案共用基準版本時，第一案通過後第二案必須失敗。費率恰於區間終點生效不影響前段。

## 版本與生效 · 取捨與反例

選帶與查費率分開。費率在工作中途變更時拒絕單一費率結算，避免任取起點或終點。按段計薪仍需新政策。

[行為契約](SPEC.md)
