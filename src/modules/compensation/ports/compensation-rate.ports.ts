/**
 * Read-only public port supplying approved compensation facts matching an account,
 * organization, membership revision, and time window to payroll inside one transaction.
 */
type ApprovedCompensationFact = Readonly<{
  id: string
  organizationId: string
  accountId: string
  membershipRevision: string
  rate: number
  effectiveFrom: number
}>

export type CompensationRatePort = {
  resolveForWindow: (request: {
    organizationId: string
    accountId: string
    membershipRevision: string
    startAt: number
    endAt: number
  }) => Promise<ApprovedCompensationFact | null>
}
