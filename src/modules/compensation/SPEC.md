# Compensation Module Specification

Migrated from the retired `operations` module. Normative keywords follow BCP 14 (RFC 2119 / RFC 8174).

## Scope

- Owns `SalaryBand`, `SalaryBandVersion`, and `Compensation`.
- Exposes read-only `compensation/rate.ports` (`CompensationRatePort`) for `payroll`.
- Consumes organization access and workforce/job.ports in the same transaction. Payroll reads approved rates only.

## Requirements

Owner 提案後由另一位 Owner 審核。每小時 Contribution 使用非負安全整數，下限 ≤ 中點 ≤ 上限。薪資帶核准後生效，版本保留核准時間與決策人。個人薪酬保留生效時間與任職快照。

## Workforce · 組織主職邊界

組織 Owner 在「人力編制 → 薪資矩陣」選格提案，另一位 Owner 在同頁核准或駁回。獨立薪資帶頁與個人薪酬的職等選單已移除。個人提案僅接受組織、帳號、時薪及生效時間，伺服器拒絕外加職等、職系與帶識別。任職異動不直接改薪。見 [Workforce SPEC](../workforce/SPEC.md)。

<a id="salary-matrix"></a>

## 薪資矩陣（已啟用）

現行職等表另顯示展幅、下一職等中點增幅及重疊額，費率提案顯示中點比率與帶內位置試算。試算不改變核准。職涯軌道、時點瀏覽及明確排除格仍屬規劃。[Workforce 規格](../workforce/SPEC.md) 定義職務事實。矩陣是依組織與查詢時點組合的唯讀視圖，無獨立寫入 API、集合或模組。

### 所有權與依賴

Workforce 負責代碼及任職資格，Compensation 負責範圍、核定和版本。按職系篩選，職位為列、職等為欄。每格以組織及完整職務代碼唯一識別。未設定的格子不提供薪資帶。職系、職位停用或職等未開放時拒絕新提案與核准。

### 唯一性與生效版本

兩案共用同一基準版本時，只能核准其中一案。核准薪資帶不改個人薪資。個人提案重新驗證成員資格、任職識別、編制版本、職務代碼、薪資帶版本及生效時間。不得直接指定職務。拒絕相同成員版本與時點的重複核定。結算讀取已核准的有效費率，不從現行目錄回算。

### 讀取時計算

ENG34 個人時薪 450，下一級中點 625。以相同組織、單位與版本時點比較，僅顯示時四捨五入。歷史核准基準與現行政策比較須分開標示。

| 指標              | 公式                              | 結果   |
| ----------------- | --------------------------------- | ------ |
| 帶寬              | (最高 − 最低) / 最低              | 53.33% |
| 相鄰中點增幅      | 下一適用職等中點 / 本級中點 − 1   | 31.58% |
| Compa-ratio       | 個人費率 / 中點                   | 94.74% |
| Range penetration | (個人費率 − 最低) / (最高 − 最低) | 37.50% |

分母為零、缺資料或沒有下一級顯示「無法計算」。對照新帶時保留負值與超過 100% 的位置並標示帶外。相鄰帶的重疊長度取兩上限較小值減兩下限較大值，最低為零。ENG34 與 ENG35 重疊 75。這些指標不驅動自動核准或付款。

### 導入與驗收

驗收跨組織隔離、同職位不同職等、撤換任職、停用、同格競爭及歷史快照。只對全新資料集啟用。

## [七層功能分配](../../../ARCHITECTURE.md#seven-scopes)

薪資矩陣位於人力編制，個人薪酬位於薪酬。企業範本與本人跨組織檢視屬規劃。團隊和庫都不是選帶鍵，報表不得推導個人時薪。

## 版本與生效 · 驗收界線

提案與核准是不同決策。核准時重查基準版本及有效時間。舊方案不得隨新薪資帶自動重算。

[設計取捨](DESIGN.md)
