# Compensation Module Specification

Migrated from the retired `operations` module. Normative keywords follow BCP 14 (RFC 2119 / RFC 8174).

## Scope

- Owns `SalaryBand`, `SalaryBandVersion`, and `Compensation`.
- Exposes read-only `compensation/rate.ports` (`CompensationRatePort`) for `payroll`.
- Consumes `organization/access.ports` and `workforce/grade.ports`. MUST NOT depend on `attendance`, `payroll`, or `finance`.

## Requirements

1. **Job Grades**: Read the active Workforce grade in the same organization. Reject the former createGrade command.
2. **Salary Bands**: Hourly Contribution ranges MUST satisfy `0 <= minimum <= midpoint <= maximum`. Direct read/list compatibility via `salaryBandOperation` (`manageSalaryBand`) remains owner-only; direct mutation is rejected (`Use salary band approval`).
3. **Version Approval**: Salary band updates go through `SalaryBandVersion` proposals checking `baseVersionId` against current version on approval. Only an independent organization owner MAY approve or reject with a non-empty reason.
4. **Personal Compensation**: Proposals bind `(organizationId, accountId, membershipRevision, assignmentId, position revision, jobGradeId, familyId, policy version, band version)`, require `rate` inside the active salary band, require `effectiveFrom >= at`, require approval by another owner before `effectiveFrom` elapses, and verify `band.versionId` has not changed since proposal.
5. **Rate Resolution**: `resolveForWindow` returns the single approved version matching `membershipRevision` with `effectiveFrom <= startAt`, or `null` if none applies or another approved version starts within `(startAt, endAt)`.
6. **Compatibility**: Preserve `operationsSalaryBands`, `operationsSalaryBandVersions`, `operationsCompensations`, `salaryBandOperation`, and audit actions (`workforce.create-grade`, `workforce.propose-salary-band`, `workforce.decide-salary-band`, `workforce.propose-compensation`, `workforce.decide-compensation`).

## Workforce · 組織主職邊界

組織 Owner 在「人力編制 → 薪資矩陣」選格提案，另一位 Owner 在同頁核准或駁回。獨立薪資帶頁與個人薪酬的職等選單已移除。個人提案僅接受組織、帳號、時薪及生效時間，伺服器拒絕外加職等、職系與帶識別。任職異動不直接改薪。見 [Workforce SPEC](../workforce/SPEC.md)。

<a id="salary-matrix"></a>

## 薪資矩陣（已啟用）

現行職等表另顯示展幅、下一職等中點增幅及重疊額，費率提案顯示中點比率與帶內位置試算。試算不改變核准。目前採職等制或職系 × 職等制。職涯軌道、時點瀏覽及明確排除格仍屬規劃。[Workforce 規格](../workforce/SPEC.md) 定義職務事實。矩陣是依組織與查詢時點組合的唯讀視圖，無獨立寫入 API、集合或模組。

### 所有權與依賴

| 權威來源                     | 唯一決策                                       | 下游使用                                      |
| ---------------------------- | ---------------------------------------------- | --------------------------------------------- |
| Organization                 | 成員資格、版本與 Owner 身分                    | Workforce 驗任職，Compensation 驗提案及核准權 |
| Workforce                    | 職系、職等與排序、職位分類與任職期間           | 提供唯讀分類、職位及主職事實                  |
| Compensation                 | 適用職等政策、薪資帶與版本、個人費率及核准快照 | Payroll 只取已核准的個人費率                  |
| Attendance、Payroll、Finance | 分別擁有工時、結算、資產移轉                   | 保留現有結算及付款流程，不查現行矩陣回算      |

已登錄 Compensation → Workforce 唯讀職等依賴。Workforce 不讀薪資。職等資格與取帶條件均為 Compensation 的政策，目前由模式和可用格決定。無需另建 GradeEligibility、BandApplicability 或分析服務。

### 矩陣讀法與雙軌

以下為虛構的每小時 Contribution，每格依序列出最低值、中點、最高值。依職等 rank 排序，目前查核准版本，下方雙軌表為未來示例。編制、Team、職稱與人員都不進入格鍵。

| 職等 | 工程            | 產品            | 財務            |
| ---- | --------------- | --------------- | --------------- |
| G3   | 300 / 350 / 420 | 280 / 340 / 400 | 待設定          |
| G4   | 375 / 475 / 575 | 360 / 450 / 540 | 350 / 425 / 500 |
| G5   | 500 / 625 / 750 | 480 / 600 / 720 | 不適用          |

| 工程職等 | IC 示例            | M 示例              | 適用規則                       |
| -------- | ------------------ | ------------------- | ------------------------------ |
| G3       | Senior Engineer    | 不適用              | 明確排除 M，不因有薪資帶就放行 |
| G4       | Staff Engineer     | Engineering Manager | 共用工程 G4                    |
| G5       | Principal Engineer | Senior Manager      | 共用工程 G5                    |

職稱只供對照。人員可以沿 IC 晉升。不同職系可有同職等的不同範圍，相鄰帶可重疊。空缺職位不影響格子存在。沒有核准資料顯示「待設定」，明確排除才顯示「不適用」。待核准版本另列，不把空格當零。

### 唯一性與生效版本

1. 每個組織只有一個生效模式。預設職等制，依組織與職等精確匹配。職系制另需同組織職系識別，禁止以共用帶或其他職系補缺。職等排序只決定展示順序。
2. 兩種目錄可分別準備，檢視切換不改政策。矩陣動態投影職等列及共用欄或職系列，空格不寫資料。格內可申請下限、中點、上限；核准前保留原版本。薪資帶及模式須另一位有效 Owner 附理由核准。
3. 切換時在目標模式的一格提案勾選一併切換。核准交易比對原模式版本、該格 baseVersionId、職等和職系。用該格與其他已核准格檢查所有未關閉職位，含凍結及空缺。未分類或缺帶拒絕整筆切換。補齊後可再審。切回職等制適用相同規則。切換不刪除原模式的核准紀錄。
4. 各格獨立版本化。核准即更新該格，只有組織生效模式中的格可供核薪。直接寫入、自己審核與同基準版本的重複核准均拒絕。

### 個人薪酬決策

1. 在組織「薪酬」選擇成員。以有效主職顯示職稱、職系、職等、帶及費率試算。缺少主職、職等、模式要求的職系或核准格時禁止提案。只有組織 Owner 可讀金額。
2. 提案與核准在交易內重讀帳號資格、成員版本、主職鎖、任職及職位、模式與核准帶。任職須覆蓋生效時間。現階段只支援即時主職，無預排調任。保存任職 ID、職位代碼及修訂、職稱、分類識別、政策版本及薪資帶快照。任職、職位版本、資格、模式版本或帶版本變更須重提。舊未決個人提案若缺任職依據只能駁回重提。
3. 同成員資格同一生效時點只允許一筆已核准費率。調職、更名、模式切換或帶改版均不改寫已核准薪酬。歷史結算沿用 resolveForWindow，跨費率生效點仍拒絕。

### 讀取時計算

工程 G4 個人時薪 450，下一級中點 625。以相同組織、單位與版本時點比較，僅顯示時四捨五入。歷史核准基準與現行政策比較須分開標示。

| 指標              | 公式                              | 結果   |
| ----------------- | --------------------------------- | ------ |
| 帶寬              | (最高 − 最低) / 最低              | 53.33% |
| 相鄰中點增幅      | 下一適用職等中點 / 本級中點 − 1   | 31.58% |
| Compa-ratio       | 個人費率 / 中點                   | 94.74% |
| Range penetration | (個人費率 − 最低) / (最高 − 最低) | 37.50% |

分母為零、缺資料或沒有下一級顯示「無法計算」。對照新帶時保留負值與超過 100% 的位置並標示帶外。相鄰帶的重疊長度取兩上限較小值減兩下限較大值，最低為零。工程 G4 與 G5 重疊 75。這些指標不驅動自動核准或付款。

### 導入與驗收

- 既有組織無需搬移職等帶。先備妥職系與職位分類，再核准目標模式需要的格。重新任職即使職等相同，也不能沿用先前的未決核薪提案。
- 集團未來只提供職系範本、職等對照與來源版本。各組織顯式匯入、檢視差異、獨立核准。範本變更不得覆寫當地金額或跨組織公開個人資料。
- 驗收同級跨職系隔離、雙軌共用與排除、模式切換邊界、同格並行核准、過期任職及帶版本、零寬與零中點、跨組織拒絕。整合測試須證明舊資料可讀、改帶後歷史結算不變、重試付款只扣一次。

## [七層功能分配](../../../ARCHITECTURE.md#seven-scopes)

薪資矩陣位於人力編制，個人薪酬位於薪酬。企業範本與本人跨組織檢視屬規劃。團隊和庫都不是選帶鍵，報表不得推導個人時薪。

## 版本與生效 · 驗收界線

提案與核准是不同決策。核准時重查基準版本及有效時間。舊方案不得隨新薪資帶自動重算。

[設計取捨](DESIGN.md)
