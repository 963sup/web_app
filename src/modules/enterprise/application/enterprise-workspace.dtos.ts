type EnterpriseInternalRepo = {
  owner: string
  name: string
  description: string
}
type EnterpriseOwnerView = {
  user: string
  label: string
}
export type EnterpriseAuditEntry = {
  id: string
  actorLabel: string
  action: string
  outcome: 'allowed' | 'denied'
  targetKind: string
  targetId: string
  occurredAtMs: number
  summary: Readonly<Record<string, string | number | boolean | null>>
}
type EnterprisePolicyView = {
  allowInternalRepositories: boolean
  allowOutsideCollaborators: boolean
  maxBasePermission: 'none' | 'read' | 'write'
}
export type EnterpriseDetailView = {
  name: string
  admin: boolean
  links: Array<{
    org: string
    active: boolean
    canApprove: boolean
    canDetach: boolean
    id: string | null
  }>
  teams: Array<string>
  owners?: Array<EnterpriseOwnerView>
  internalRepos?: Array<EnterpriseInternalRepo>
  policy?: EnterprisePolicyView
}
export type EnterpriseRosterMember = { org: string; user: string; label?: string }
export type EnterpriseTeamCandidate = { user: string; label: string }
