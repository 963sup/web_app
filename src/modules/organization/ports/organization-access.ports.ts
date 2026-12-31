export type OrganizationAccess = {
  staffing?: (org: string) => Promise<{ users: Array<string>; teams: Array<string> }>
  generation?: (org: string, slug: string) => Promise<string | null>
  membership: (org: string, user: string) => Promise<string | null>
  organizations: (user: string) => Promise<Array<string>>
  scope: (org: string) => string
  role: (org: string, user: string) => Promise<'owner' | 'member' | null>
  teams: (org: string, user: string) => Promise<Array<string>>
  team: (org: string, slug: string) => Promise<string | null>
  basePermission?: (org: string) => Promise<'none' | 'read' | 'triage' | 'moderate' | 'write'>
  governance?: (
    org: string,
    user: string,
  ) => Promise<{
    readIssues: boolean
    limits: Array<string>
    assignments: Array<{
      kind: 'user' | 'team'
      target: string
      level: 'read' | 'triage' | 'moderate' | 'write' | 'maintain' | 'admin'
    }>
    sources: Array<{
      kind: 'user' | 'team'
      target: string
      level: 'read' | 'triage' | 'moderate' | 'write' | 'maintain' | 'admin'
    }>
  }>
}
