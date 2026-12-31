# Payroll

狀態：已啟用 Bounded Context，自原 `operations` 拆分而來；保留 `operationsSettlements` Collection 與 `settlement-${attendanceId}` 交易識別相容性。

## 責任範圍

Payroll 唯一擁有薪資結算（Settlement）、結算提案、整數計薪快照、獨立核准與付款結果。

Payroll MUST NOT 直接存取 `attendance`、`compensation` 或 `finance` 的 Repository、Firestore Collection、Aggregate 或 Adapter。跨模組協作 MUST 透過下列公開 Ports 在同一筆 Firestore 交易內執行：

- `attendance/settlement-source.ports`（`AttendanceSettlementSource`）：唯讀取得已完成出勤事實與 `membershipRevision`。
- `compensation/rate.ports`（`CompensationRatePort`）：唯讀解析符合帳號、組織、資格版本與出勤時間區間的單一核准薪酬事實。
- `finance/transfer.ports`（`FinanceTransferPort`）：以冪等交易識別碼執行組織錢包至成員錢包的資產移轉。

## Settlement（結算）

| 屬性              | 說明                                                           |
| ----------------- | -------------------------------------------------------------- |
| Id / AttendanceId | 結算與對應出勤的唯一識別碼（文件 ID 為 `attendanceId`）        |
| OrganizationId    | 所屬組織識別碼                                                 |
| AccountId         | 受薪成員帳號識別碼                                             |
| CompensationId    | 所採用的已核准個人薪酬紀錄識別碼                               |
| DurationMs        | 出勤總時長（毫秒，非負安全整數）                               |
| Rate              | 每小時費率（Contribution，非負安全整數）                       |
| Amount            | 結算金額：`floor(durationMs * rate / 3600000)`                 |
| Approval          | 提案與獨立審核紀錄                                             |
| Payment           | 選填；`{ transactionId: "settlement-<attendanceId>", paidAt }` |

### 基本規則

- 系統 MUST 以 `BigInt` 計算 `Number((BigInt(durationMs) * BigInt(rate)) / 3600000n)`，採向下取整且結果 MUST 為非負安全整數。
- 提案結算時，對應出勤 MUST 已完成（`clockOutAt` 存在且 `clockInAt <= clockOutAt <= at`），且 `operationsSettlements` 中 MUST NOT 已存在該 `attendanceId` 的結算紀錄。
- 提案結算時，`CompensationRatePort.resolveForWindow` MUST 回傳單一核准且資格版本相同的薪酬；若缺失或出勤區間 `(clockInAt, clockOutAt)` 內發生薪酬變更，系統 MUST 以 `Missing or changing compensation` 拒絕提案。
- 結算核准與駁回 MUST 由不同於提案人的授權者執行（`decidedBy !== requestedBy`），並 MUST 記錄非空理由與時間。
- 付款前，結算狀態 MUST 為 `approved` 且 `amount > 0`；交易識別碼 MUST 為 `settlement-${attendanceId}`。
- 系統在執行付款轉帳前，MUST 先透過 `FinanceTransferPort.hasTransaction` 檢查交易識別碼衝突；若已存在未綁定於本結算的交易，MUST 拒絕執行。
- 對已標記 `payment` 的結算重複呼叫 `pay` 時，系統 MUST 直接回傳既有結算紀錄，不得重複轉帳。
- 付款時的錢包餘額扣除、交易紀錄建立、結算付款狀態更新與稽核紀錄 MUST 在同一筆 Firestore 交易內原子完成；任一步驟失敗 MUST 整體回滾。

## 相容性保留

- Firestore Collection 名稱 MUST 維持為 `operationsSettlements`，文件 ID 為 `attendanceId`。
- 付款交易識別碼格式 MUST 維持為 `settlement-${attendanceId}`。
- 對外操作名稱（`proposeSettlement`、`decideSettlement`、`paySettlement`）與稽核動作前綴（`workforce.*`）維持不變。

## Workforce · 組織主職邊界

離任不阻擋歷史工時結算。任職異動不改寫薪酬快照。 [Workforce SPEC](../workforce/SPEC.md)

[薪資政策](../compensation/SPEC.md#salary-matrix) 不改變歷史費率解析。結算不可直接讀取當前薪資矩陣或任職資料。

## [七層功能分配](../../../ARCHITECTURE.md#seven-scopes)

組織結算，帳號收款。未來庫成本按工作區段分攤，合計須與結算相符。分攤不建立第二筆 Settlement 或觸發第二次轉帳。

## 核准與付款分離 · 驗收界線

PAY-01 同出勤已有結算即拒絕新提案，包括已駁回者。PAY-02 付款須已核准、金額正且尚無 payment。PAY-03 兩端錢包和付款結果共同提交。

[設計取捨](DESIGN.md)

## 操作介面

從可操作的出勤或結算列確認提案、審核或付款。審核必須明選結果並填寫理由。
