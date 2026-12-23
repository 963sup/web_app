export type OrganizationAccess = {
  scope: (org: string) => string
  role: (org: string, user: string) => Promise<'owner' | 'member' | null>
  teams: (org: string, user: string) => Promise<Array<string>>
  team: (org: string, slug: string) => Promise<string | null>
}
