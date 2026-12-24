# Context: Identity (`src/modules/identity`)

## Registry

- **Purpose**: Own account eligibility and login methods
- **Owns**: `account`, `identity-binding`
- **Decides**: `exchange`, `lifecycle`
- **Consumes**: none
- **Publishes**: none (inbound port: `ports/identity-exchange.ports.ts`)

## Data Ownership

- `accounts` — `Account` aggregate roots keyed by UUID v4 `AccountId`
- `identities` — unique external identity lookup index (commits atomically with `accounts`)
- `handles` — shared unique `@handle` reservation namespace (also checked by `organization`)
- `proofs` — short-lived external proof consumption receipts (5-minute TTL, single-use)
- `links` — short-lived cross-device binding codes (2-minute TTL, single-use)
- Browser sessions belong to `platform/session` (`sessions`), not `identity`

## Vocabulary & Invariants

- `Account` is the aggregate root owning one or more `IdentityBinding` records.
- `ExternalIdentity` equality compares all three fields: `(provider, issuer, subject)`.
- Account creation requires explicit user registration; accounts never auto-merge across providers by email or display name.
- Link code issuance requires an unbound source; claiming requires a valid session issued within 5 minutes and deletes the code on single use.
- Unlinking requires a recent session (within 5 minutes) and revokes the unique index plus all of the user's sessions.
- Account status changes (`changeStatus` suspend/restore) are server-only and revoke all sessions on transition.

## Rejected Transitions

- Inferring ownership or merging accounts from email or display name.
- Foreign claim attempts, proof replay, or expired proof/link-code redemption.
- Suspended accounts reading protected state or adding bindings.
- Unlinking the final remaining login method.
- Exposing suspend/restore operations to public client endpoints.

## Verification

- `tests/oracles/identity.test.ts`
- `tests/integration/identity.test.ts`, `tests/integration/login.test.ts`
- `tests/e2e/identity.spec.ts`
- Run `pnpm test` and `pnpm firebase:exec 'pnpm test:integration'`

## Domain reference

- **擁有事實與集合**：`accounts`（`Account` 聚合根，UUID v4 `AccountId`）、`identities`（唯一索引）、`handles`（個人 `@handle` 唯一預留）、`proofs`（外部交換收據）、`links`（短效跨裝置綁定碼）。公開查詢契約：`identity/channel-binding.ports`、`identity/directory.ports`。Platform 的 `SessionStore` 於 `sessions` 僅存憑證雜湊指向的快照。
- **核心規則與交易**：
  - 外部身分以 `(provider, issuer, subject)` 完整比較（`issuer` 為 Firebase 專案、LINE Login Channel 或 Telegram Bot ID）。不同來源即使顯示名稱或信箱相同亦不自動合併；僅本人明確註冊時建立帳號。
  - Server Composition 在同一 Firestore 交易內讀取資格、寫入索引與聚合、消耗證明、輪替 Session。重送同一證明失敗；新的有效證明可登入同一帳號；停權阻止讀取與綁定。
  - 綁定碼僅由未綁定來源取得；領取者須具 5 分鐘內簽發的有效 Session；2 分鐘內成功使用一次即刪除。登出僅刪除當前 Session。
  - 解除綁定要求 5 分鐘內簽發的本人 Session，禁止移除最後一種登入方式，並同步刪除唯一索引與本人所有 Session。
  - 停權與恢復僅供可信伺服器操作（`changeStatus`），切換狀態時清除所有 Session。
  - Bot 僅驗證發言者外部身分執行單次請求，不建立瀏覽器 Session。
- **驗證**：`tests/oracles/identity.test.ts`、`tests/integration/identity.test.ts`、`tests/integration/login.test.ts`、`tests/e2e/identity.spec.ts`。
