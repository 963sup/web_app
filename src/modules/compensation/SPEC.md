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
4. **Personal Compensation**: Proposals bind `(organizationId, accountId, membershipRevision, jobGradeId)`, require `rate` inside the active salary band, require `effectiveFrom >= at`, require approval by another owner before `effectiveFrom` elapses, and verify `band.versionId` has not changed since proposal.
5. **Rate Resolution**: `resolveForWindow` returns the single approved version matching `membershipRevision` with `effectiveFrom <= startAt`, or `null` if none applies or another approved version starts within `(startAt, endAt)`.
6. **Compatibility**: Preserve `operationsSalaryBands`, `operationsSalaryBandVersions`, `operationsCompensations`, `salaryBandOperation`, and audit actions (`workforce.create-grade`, `workforce.propose-salary-band`, `workforce.decide-salary-band`, `workforce.propose-compensation`, `workforce.decide-compensation`).

## Workforce · 組織主職邊界

組織 Owner 在「人力編制 → 職等」建立職等，再於「薪資帶」依職等提案。薪資帶以組織與 jobGradeId 為鍵。同職等跨職系共用核准帶。職等更名與排序更新沿用原識別，既有核准帶和未決提案不重建。姓名、職稱、職系與團隊均不參與選帶。未定職等不推算金額，尚無生效帶不顯示零。任職異動不自動建立、撤銷或修改個人薪酬。 [Workforce SPEC](../workforce/SPEC.md)

<a id="salary-matrix"></a>

## 薪資帶矩陣設計（提案，未啟用）

現行職等表另顯示展幅、下一職等中點增幅及重疊額，費率提案顯示中點比率與帶內位置試算。試算不改變核准。下列設計只在組織明確採用後生效。[Workforce 規格](../workforce/SPEC.md) 定義職務事實。矩陣是依組織與查詢時點組合的唯讀視圖，無獨立寫入 API、集合或模組。

### 所有權與依賴

| 權威來源                     | 唯一決策                                       | 下游使用                                      |
| ---------------------------- | ---------------------------------------------- | --------------------------------------------- |
| Organization                 | 成員資格、版本與 Owner 身分                    | Workforce 驗任職，Compensation 驗提案及核准權 |
| Workforce                    | 職系、職等與排序、職位分類與任職期間           | 現行唯讀職等契約，任職資格查詢待規劃          |
| Compensation                 | 適用職等政策、薪資帶與版本、個人費率及核准快照 | Payroll 只取已核准的個人費率                  |
| Attendance、Payroll、Finance | 分別擁有工時、結算、資產移轉                   | 保留現有結算及付款流程，不查現行矩陣回算      |

已登錄 Compensation → Workforce 唯讀職等依賴。Workforce 不讀薪資。職等資格與取帶條件均為 Compensation 的政策，初期由可用格及明確排除條件表達。無需另建 GradeEligibility、BandApplicability 或分析服務。

### 矩陣讀法與雙軌

以下為虛構的每小時 Contribution，每格依序列出最低值、中點、最高值。依職等 rank 排序，查詢可指定時點與軌道。編制、Team、職稱與人員都不進入格鍵。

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

1. 每個組織在任一時點只有一種選帶模式。現有模式以組織及職等為鍵。矩陣首版加入職系。只有確有差異化定價需求才把軌道加入完整鍵，切換前補齊所有適用組合。禁止同時套用通用帶與特定帶，查無資料不得降級。
2. 穩定的 SalaryBand 識別對應一個格鍵。SalaryBandVersion 保存識別、適用條件快照、數值、基準版本、核准資訊及生效時間。適用條件變更建立新格。保留原集合，先驗證舊鍵與新鍵不碰撞。讀取舊版無新增欄位的紀錄時按原職等語意處理。
3. 沿用非負安全整數與 minimum ≤ midpoint ≤ maximum。中點由政策指定。首版核准即生效，以同格下一次核准的生效時刻作為上一版排他終點，無後版則持續有效。未來預排才擴充顯式區間。禁止回填重寫歷史、相同起點或有效版本重疊。
4. 另一位有效 Owner 才能附理由核准或駁回。在同一交易重新檢查權限、格鍵、baseVersionId 與當前版本，併發首次建格也只能一筆成功。保留決策、操作者、時間、前後版本及既有 audit action。舊直接修改入口持續拒絕。

### 個人薪酬決策

1. 提案保留原有資格版本與時間限制。按生效日解析組織模式及有效主職，驗證職等適用性，精確選出唯一已核准版本，檢查費率含上下界。缺格、多重命中、期間失效或軌道不符均拒絕並指出原因。
2. 在原個人薪酬版本保存模式、任職與分類的識別和修訂、職系、適用軌道、職等、帶版本、範圍、時薪與生效時刻。核准交易重讀資格、任職、政策與帶版本。任一決策依據變動即拒絕舊提案，要求重提。
3. 一個成員資格在同一時點只有一個基準費率。已核准後的調職、晉升、帶改版或離任只提示複核，不自動調薪。歷史結算沿用 resolveForWindow，跨費率生效點仍拒絕。薪資異動須另提新案。
4. 矩陣頁可切換時點、查看該格核准歷史與版本差異。管理與個人落點沿用既有授權，先驗權再投影。組織名冊、企業範本及一般成員不得藉由矩陣取得他人薪資。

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

- 已支援主職、職系與職等，職種目錄及軌道可延後。先以唯讀預覽列出缺格、重複、未分類、帶外個案及未決提案。覆核所有適用格及受影響成員後，才由組織核准切換時點。未決舊案須結清或重提。
- 再啟用個人薪酬綁定，最後增加分析。回退須留下模式版本與理由，先確認舊模式可用，禁止刪除新版本或改動既有費率。未採用組織不需遷移。
- 集團未來只提供職系範本、職等對照與來源版本。各組織顯式匯入、檢視差異、獨立核准。範本變更不得覆寫當地金額或跨組織公開個人資料。
- 驗收同級跨職系隔離、雙軌共用與排除、模式切換邊界、同格並行核准、過期任職及帶版本、零寬與零中點、跨組織拒絕。整合測試須證明舊資料可讀、改帶後歷史結算不變、重試付款只扣一次。

## [七層功能分配](../../../ARCHITECTURE.md#seven-scopes)

現行管理入口在組織的薪資帶與薪酬區塊。企業範本、本人跨組織檢視及職系矩陣屬規劃。團隊和庫都不是選帶鍵，報表不得推導個人時薪。

## 版本與生效 · 驗收界線

提案與核准是不同決策。核准時重查基準版本及有效時間。舊方案不得隨新薪資帶自動重算。

[設計取捨](DESIGN.md)
