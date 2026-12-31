export type RepoDetailView = {
  ownerHandle: string
  ownerKind: 'personal' | 'organization'
  name: string
  description: string
  permission: string
  repositoryId?: string
  revision: number
  canTransfer: boolean
  nextVisibility: 'private' | 'internal' | null
  canManage: boolean
  canManageAccess: boolean
  archiveAction: 'archive' | 'unarchive' | null
  base?: string
  sources: Array<{ kind: string; target: string; level: string }>
  visibility: 'internal' | 'private'
  affiliated: boolean
  archived?: boolean
  allowInternalRepositories?: boolean
  allowOutsideCollaborators?: boolean
  grantChoices: {
    members: Array<{ userId: string; label: string }>
    teams: Array<string>
    enterpriseTeams: Array<string>
  }
  grantLevels: ReadonlyArray<string>
  canGrantTeam: boolean
  canGrantEnterpriseTeam: boolean
  grants: Array<{
    changeAction: 'team' | 'enterpriseTeam' | 'grant'
    removeAction: 'unteam' | 'unenterprise' | 'revoke'
    type: string
    target: string
    label: string
    level: string
  }>
  canWrite: boolean
  canAdmin: boolean
  starred: boolean
  starCount: number
  subscription: 'watching' | 'participating' | 'ignored' | null
  counts: { issues: number; discussions: number; projects?: number; watchers: number }
}
export type OwnerRepoItem = {
  name: string
  permission: string
}
export type RepoLinkItem = OwnerRepoItem & {
  owner: string
}
