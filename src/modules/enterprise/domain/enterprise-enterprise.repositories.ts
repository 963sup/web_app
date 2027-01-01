import type { EnterprisePolicy } from '../../membership/contracts'
import type { EnterpriseTeams } from '../../team/contracts'
import type { Enterprise, OrganizationAffiliation } from './enterprise-enterprise.aggregates'

export type GroupStore = EnterpriseTeams & {
  get: (slug: string) => Promise<Enterprise | undefined>
  create: (group: Enterprise) => void
  updateOwners: (slug: string, owners: ReadonlyArray<string>) => void
  updatePolicy: (slug: string, policy: EnterprisePolicy) => void
  owned: (user: string) => Promise<Array<string>>
  link: (org: string) => Promise<OrganizationAffiliation | undefined>
  links: (slug: string) => Promise<Array<OrganizationAffiliation>>
  save: (link: OrganizationAffiliation) => void
  detach: (org: string) => void
}
