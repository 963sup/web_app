export type MembershipReader = {
  staffing?: (org: string) => Promise<Array<string>>
  membership: (org: string, user: string) => Promise<string | null>
  organizations: (user: string) => Promise<Array<string>>
  scope: (org: string) => string
  role: (org: string, user: string) => Promise<'owner' | 'member' | null>
  teams: (org: string, user: string) => Promise<Array<string>>
  team: (org: string, slug: string) => Promise<string | null>
  settings?: (org: string) => Promise<OrganizationSettings>
}
export type OrganizationSettings = {
  basePermission?: 'none' | 'read' | 'triage' | 'moderate' | 'write'
  readIssues?: boolean
  limits?: Array<string>
  allocations?: Array<{
    kind: 'user' | 'team'
    target: string
    membership: string
    role: 'read' | 'triage' | 'moderate' | 'write' | 'maintain' | 'admin'
  }>
}
