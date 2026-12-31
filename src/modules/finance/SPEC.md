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
