import type { EnterprisePolicy } from '../domain/enterprise-enterprise.aggregates'

export type EnterpriseScope = {
  peers: (organizations: ReadonlyArray<string>) => Promise<Array<string>>
  resolve: (
    org: string,
    actor: string,
  ) => Promise<{
    link: string
    member: boolean
    teams: Array<string>
    policy?: EnterprisePolicy
  } | null>
  team: (org: string, name: string) => Promise<string | null>
}
