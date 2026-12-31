# Finance Module Specification

Migrated from the retired `operations` module. Normative keywords follow BCP 14 (RFC 2119 / RFC 8174).

## Scope

- Owns `Contribution`, `Wallet`, `Budget`, `Transaction`, `Issuance`, and `Transfer` persisted in `operationsWallets` and `operationsTransactions`.
- Exposes `finance/transfer.ports` (`FinanceTransferPort`) for atomic organization-to-account payouts invoked by `payroll`.
- MUST NOT depend on `payroll`, `attendance`, or `compensation`.

## Requirements

1. **Contribution Amounts**: Balances and amounts MUST be non-negative safe integers. Issuance and transfer amounts MUST be strictly positive safe integers.
2. **Wallet Ownership**: Each legal owner (`platform`, `enterprise`, `organization`, `account`) has exactly one deterministic `walletId`. Initial balance is `0`. Retired kinds (`team`, `enterprise-team`, `repository`) MUST be rejected.
3. **Issuance**: Only the platform issuer configured by `WEB_APP_CONTRIBUTION_ISSUER_ACCOUNT_ID` (verified active account inside the transaction) MAY issue new Contribution, and issuance MUST target the `platform` wallet only.
4. **Budgets**: `enterprise` wallets MAY allocate budgets to `enterprise-team`; `organization` wallets MAY allocate budgets to `team` or `repository`. Total unspent active budgets MUST NOT exceed wallet balance. Closing a budget releases its unspent remainder while preserving spend history.
5. **Transfers & Idempotency**: General transfers MUST NOT consume reserved budget funds. Replaying a transaction ID with identical parameters returns the existing record; any parameter mismatch MUST throw `Transaction id conflict`.
6. **Compatibility**: Preserve `operationsWallets`, `operationsTransactions`, `issueContribution`, and `wallet.issue` audit action names without schema migration or dual-write.

## [七層功能分配](../../../ARCHITECTURE.md#seven-scopes)

企業與組織各自持有錢包。企業團隊只承接企業預算，組織團隊與工作庫只承接組織預算。配置不授予發行權。規劃中的預算畫面必須顯示出資錢包與配置對象。

## 資產守恆 · 驗收界線

FIN-01 一般轉帳在兩端等額增減，不能耗用保留額。FIN-02 授權後才可取回匹配的原交易。關閉預算只釋放未用額。

[設計取捨](DESIGN.md)
