import type { Value } from '../../../shared/primitives/schema'
import {
  either,
  flag,
  list,
  nil,
  numeric,
  one,
  optional,
  readonlyList,
  shape,
  text,
} from '../../../shared/primitives/schema'

export const readRepoDetailView = shape({
  ownerHandle: text,
  ownerKind: one('personal', 'organization'),
  name: text,
  description: text,
  permission: text,
  accessPaths: optional(list(shape({ kind: text, level: text }))),
  repositoryId: optional(text),
  revision: numeric,
  canTransfer: flag,
  nextVisibility: either(nil, one('private', 'internal')),
  canManage: flag,
  canManageAccess: flag,
  canConfigureLocation: optional(flag),
  archiveAction: either(nil, one('archive', 'unarchive')),
  base: optional(text),
  sources: list(shape({ kind: text, target: text, level: text })),
  visibility: one('private', 'internal'),
  affiliated: flag,
  archived: optional(flag),
  allowInternalRepositories: optional(flag),
  allowOutsideCollaborators: optional(flag),
  grantChoices: shape({
    members: list(shape({ userId: text, label: text })),
    teams: list(text),
    enterpriseTeams: list(text),
  }),
  grantLevels: readonlyList(text),
  canGrantTeam: flag,
  canGrantEnterpriseTeam: flag,
  grants: list(
    shape({
      changeAction: one('team', 'enterpriseTeam', 'grant'),
      removeAction: one('revoke', 'unteam', 'unenterprise'),
      type: text,
      target: text,
      label: text,
      level: text,
    }),
  ),
  canWrite: flag,
  canAdmin: flag,
  starred: flag,
  starCount: numeric,
  subscription: either(nil, one('watching', 'participating', 'ignored')),
  counts: shape({
    issues: numeric,
    discussions: numeric,
    projects: optional(numeric),
    watchers: numeric,
  }),
})
export const readRepoLinkItem = shape({ name: text, permission: text, owner: text })
export const readWeeklyRepo = shape({ owner: text, name: text, count: numeric })

export type RepoDetailView = Value<typeof readRepoDetailView>
export type RepoLinkItem = Value<typeof readRepoLinkItem>

export type OwnerRepoItem = Omit<RepoLinkItem, 'owner'>
