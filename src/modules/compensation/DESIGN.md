# 薪酬版本｜核准兩次檢查

現行設計 · [程式入口](application/compensation-record.services.ts) · [行為規格](SPEC.md) · [所有權契約](AGENTS.md)

## 資料流與決策點

組織以完整職務代碼查找每小時 Contribution 範圍，核准交易比對 baseVersionId。

## 一致性與邊界

resolveForWindow 讀取區間開始時已生效且全程適用的核定費率。期間改價則拒絕整段結算。

## 選帶與快照

operationsSalaryBands 的鍵為組織加冒號及完整職務代碼。矩陣以職位為列、職等為欄。提案與核准透過 workforce/job.ports 重查同組織任職與分類，保存版本與範圍，拒絕過期提案。

## 驗證重點

兩案共用基準版本時，第一案通過後第二案必須失敗。費率恰於區間終點生效不影響前段。

## 版本與生效 · 取捨與反例

選帶與查費率分開。費率在工作中途變更時拒絕單一費率結算，避免任取起點或終點。按段計薪仍需新政策。

[行為契約](SPEC.md)
