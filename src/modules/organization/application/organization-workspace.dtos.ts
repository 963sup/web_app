export type MemberRow = {
  canRemove: boolean
  roleAction: 'member' | 'owner' | null
  org: string
  userId: string
  label?: string
  role: string
}
export type InviteRow = {
  id: string
  org: string
  target?: string
  label?: string
  status: string
  expired: boolean
  canRespond: boolean
  canRevoke: boolean
}
export type OrganizationAuditEntry = {
  id: string
  actorLabel: string
  action: string
  outcome: 'allowed' | 'denied'
  targetKind: string
  targetId: string
  occurredAtMs: number
  summary: Readonly<Record<string, string | number | boolean | null>>
}
export type TeamView = {
  canDelete: boolean
  canManage: boolean
  candidates: Array<{ userId: string; label: string }>
  roster: Array<{
    canDrop: boolean
    roleAction: 'promote' | 'demote' | null
    team: string
    userId: string
    label: string
    role: 'member' | 'maintainer'
  }>
}
export type OwnerTeamItem = {
  team: string
  parent: string
  role: string | null
  owner: boolean
}
export type Grant = { kind: 'user' | 'team'; target: string; role: string }
export type RoleSettings = {
  review: Array<string>
  revision: number
  base: string
  max: string
  effective: string
  limits: Array<string>
  readIssues: boolean
  grants: Array<Grant>
  members: Array<{ id: string; label: string }>
  teams: Array<string>
}
