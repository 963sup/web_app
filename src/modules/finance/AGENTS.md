# Context

## Purpose
Own contribution wallets, reserved budgets, immutable transactions, issuance policy, and atomic idempotent asset transfers.

## Owns
- `wallet`, `budget`, and `transaction` facts persisted in `operationsWallets` and `operationsTransactions` via `adapters/finance-wallet.outbound.ts`.
- Issuance authorization predicate (`domain/finance-issuance.policies.ts`) and deterministic wallet identity derivation (`domain/finance-wallet.aggregates.ts`).

## Decides
- `issuance` (`domain/finance-issuance.policies.ts`, `application/finance-wallet.services.ts`).
- `transfer` (`domain/finance-transaction.aggregates.ts`, `application/finance-wallet.services.ts`).

## Consumes
- None. `finance` MUST NOT depend on `payroll`, `attendance`, or `compensation`.

## Invariants
- All Contribution amounts MUST be non-negative safe integers; issuance and transfer amounts MUST be positive safe integers.
- Newly issued Contribution MUST enter only the `platform` wallet through trusted server entry `issueContribution` gated by `WEB_APP_CONTRIBUTION_ISSUER_ACCOUNT_ID`.
- Active reserved budget remainders MUST NOT exceed wallet balance; ordinary transfers MUST NOT spend reserved funds.
- Transaction records are immutable and deduplicated by `transactionId`; conflicting replays MUST fail closed.
- Preserve `operationsWallets` and `operationsTransactions` collection names, document IDs, and field schemas.

## Rejected Transitions
- Creating wallets for retired owner kinds (`team`, `enterprise-team`, `repository`).
- Direct balance mutation, negative balances, zero/negative transfers, over-allocation, spending closed or exhausted budgets, or conflicting transaction replay.

## Failure Semantics
- Fail closed with explicit errors (`Denied`, `Wallet not found`, `Invalid owner`, `Invalid contribution`, `Positive contribution required`, `Insufficient available funds`, `Insufficient budget`, `Transaction id conflict`, `Invalid wallet snapshot`, `Invalid transaction snapshot`).
- Any transfer failure leaves source/target wallets and transactions unchanged within the enclosing Firestore transaction.

## Verification
- Unit tests: `tests/unit/wallet.test.ts`, `tests/unit/operations.test.ts`.
- Oracle tests: `tests/oracles/budget.test.ts`.
- Integration tests: `tests/integration/wallet.test.ts`.
- Architecture & collection ownership: `tests/contracts/architecture.test.mjs`.
