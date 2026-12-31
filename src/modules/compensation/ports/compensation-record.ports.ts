import type { Compensation } from '../domain/compensation-record.aggregates'

export type CompensationStore = {
  load: (id: string) => Promise<Compensation | null>
  create: (value: Compensation) => void
  save: (value: Compensation) => void
  versions: (organizationId: string, accountId: string) => Promise<ReadonlyArray<Compensation>>
}

export type CompensationAuthorization = (request: {
  actorAccountId: string
  organizationId: string
  accountId?: string
  membershipRevision?: string
  action: 'band' | 'propose' | 'decide'
}) => Promise<boolean>
