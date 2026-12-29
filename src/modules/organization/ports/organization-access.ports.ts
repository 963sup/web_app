export type OrganizationAccess = {
  membership: (org: string, user: string) => Promise<string | null>
  organizations: (user: string) => Promise<Array<string>>
  scope: (org: string) => string
  role: (org: string, user: string) => Promise<'owner' | 'member' | null>
  teams: (org: string, user: string) => Promise<Array<string>>
  team: (org: string, slug: string) => Promise<string | null>
  basePermission?: (org: string) => Promise<'none' | 'read' | 'write'>
}
