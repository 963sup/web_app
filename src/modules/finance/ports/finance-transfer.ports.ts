/**
 * Minimal public port allowing payroll to execute idempotent organization-to-account
 * Contribution transfers within the caller's shared Firestore transaction.
 */
export type FinanceTransferPort = {
  hasTransaction: (transactionId: string) => Promise<boolean>
  transfer: (request: {
    transactionId: string
    sourceOrganizationId: string
    targetAccountId: string
    amount: number
    actorAccountId: string
  }) => Promise<Readonly<{ id: string }>>
}
