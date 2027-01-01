import type {
  Enterprise,
  EnterprisePolicy,
  EnterpriseTeamMembership,
  OrganizationAffiliation,
} from './enterprise-enterprise.aggregates'

export type GroupStore = {
  get: (slug: string) => Promise<Enterprise | undefined>
  create: (group: Enterprise) => void
  updateOwners: (slug: string, owners: ReadonlyArray<string>) => void
  updatePolicy: (slug: string, policy: EnterprisePolicy) => void
  owned: (user: string) => Promise<Array<string>>
  link: (org: string) => Promise<OrganizationAffiliation | undefined>
  links: (slug: string) => Promise<Array<OrganizationAffiliation>>
  save: (link: OrganizationAffiliation) => void
  detach: (org: string) => void
  teams: (slug: string) => Promise<Array<string>>
  team: (slug: string, team: string) => Promise<boolean>
  createTeam: (slug: string, team: string) => void
  seats: (
    slug: string,
    field: 'team' | 'user' | 'link',
    key: string,
  ) => Promise<Array<EnterpriseTeamMembership>>
  assign: (slug: string, seat: EnterpriseTeamMembership) => void
  drop: (slug: string, team: string, user: string) => void
}
