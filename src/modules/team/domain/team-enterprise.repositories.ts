export type EnterpriseTeamMembership = {
  org: string
  team: string
  user: string
  link: string
  membership: string
}
export type EnterpriseTeamStore = {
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
