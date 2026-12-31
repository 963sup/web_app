# Attendance Module Specification

Migrated from the retired `operations` module. Normative keywords follow BCP 14 (RFC 2119 / RFC 8174).

## Scope

- Owns `Attendance`, `AttendanceSegment`, `ActiveAttendance`, `LocationPolicy`, and `LocationEvidence`.
- Exposes read-only `attendance/settlement-source.ports` (`AttendanceSettlementSource`) for `payroll`.
- MUST NOT depend on `compensation`, `payroll`, or `finance`.

## Requirements

1. **Uniqueness**: An account MUST have at most one active attendance record across all organizations, enforced transactionally via `operationsActiveAttendances`.
2. **Segment Continuity**: `clockIn` creates the first segment at `clockInAt`; `transferAttendance` closes the active segment and opens a new segment for a different repository at the exact same timestamp; `clockOut` closes the final segment and records `clockOutAt`.
3. **Qualification Revision**: `membershipRevision` is captured at clock-in and preserved unchanged through transfer and clock-out; historical attendance records are never invalidated by later membership changes.
4. **Location Verification**: Repositories support `unrestricted`, `location_required`, and `geofence_required` policies. When required, accuracy MUST satisfy `accuracy <= maxAccuracy`, timestamp MUST fall within `[now - 60000, now + 10000]`, and geofenced samples MUST satisfy `distance + accuracy <= radius`.
5. **Compatibility**: Preserve `operationsAttendances`, `operationsActiveAttendances`, `operationsAttendanceLocationPolicies`, `operationsAttendanceLocationEvidence`, and audit action names (`workforce.clock-in`, `workforce.transfer-attendance`, `workforce.clock-out`, `workforce.configure-location-policy`).

## Workforce · 組織主職邊界

An assignment does not replace membershipRevision or change clock-out eligibility. [Workforce SPEC](../workforce/SPEC.md)

## [七層功能分配](../../../ARCHITECTURE.md#seven-scopes)

現行從組織出勤入口選擇同組織的工作庫。轉場保留連續區段。個人庫不適用。規劃中的團隊與庫彙總不得直接返回原始定位證據。

## 儲存庫工作場域

組織擁有者可從未封存的組織儲存庫設定或組織出勤頁編輯同一筆場域政策。地址依 repositoryId 儲存，最多 240 字。個人儲存庫不提供此設定。

輸入地址不會自動對外查詢。選擇地理圍欄並按「查詢地址」才會透過伺服器使用 GOOGLE_MAPS_API_KEY 向 Google Maps 查詢。管理者核對結果、手輸半徑（公尺）後儲存。變更地址會清除原中心。無地址的場域仍可使用裝置定位。員工打卡沿用已儲存的中心與半徑，不重送地址給地理編碼服務。

## 工時連續性 · 驗收界線

ATT-01 同帳號跨組織最多一筆有效出勤。打卡開段，轉場同時結束與開段，下班封存最後區段。

[設計取捨](DESIGN.md)
