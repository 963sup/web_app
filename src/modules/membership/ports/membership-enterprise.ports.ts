export type BasePermissionLevel = 'none' | 'read' | 'write'
export type EnterprisePolicy = Readonly<{
  allowInternalRepositories: boolean
  allowOutsideCollaborators: boolean
  maxBasePermission: BasePermissionLevel
}>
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
