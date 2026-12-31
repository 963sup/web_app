import type { Value } from '../../../shared/primitives/schema'
import {
  either,
  flag,
  list,
  nil,
  numeric,
  one,
  optional,
  shape,
  text,
} from '../../../shared/primitives/schema'

export const readTeamView = shape({
  canDelete: flag,
  canManage: flag,
  candidates: list(shape({ userId: text, label: text })),
  roster: list(
    shape({
      canDrop: flag,
      roleAction: either(nil, one('promote', 'demote')),
      team: text,
      userId: text,
      label: text,
      role: one('member', 'maintainer'),
    }),
  ),
})

export type TeamView = Value<typeof readTeamView>
const member = shape({
  canRemove: flag,
  roleAction: either(one('member', 'owner'), nil),
  org: text,
  userId: text,
  label: optional(text),
  role: text,
})
const invite = shape({
  id: text,
  org: text,
  target: optional(text),
  label: optional(text),
  status: text,
  expired: flag,
  canRespond: flag,
  canRevoke: flag,
})
export const readMembers = list(member)
export const readInvites = list(invite)
export type MemberRow = Value<typeof member>
export type InviteRow = Value<typeof invite>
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
export type OwnerTeamItem = {
  team: string
  parent: string
  role: string | null
  owner: boolean
}
const grant = shape({ kind: one('user', 'team'), target: text, role: text })
export type Grant = Value<typeof grant>
export const readRoleSettings = shape({
  review: list(text),
  revision: numeric,
  base: text,
  max: text,
  effective: text,
  limits: list(text),
  readIssues: flag,
  grants: list(grant),
  members: list(shape({ id: text, label: text })),
  teams: list(text),
})
export type RoleSettings = Value<typeof readRoleSettings>
