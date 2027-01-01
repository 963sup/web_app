import type { Value } from '../../../shared/primitives/schema'
import {
  either,
  flag,
  list,
  nil,
  one,
  optional,
  shape,
  text,
} from '../../../shared/primitives/schema'

export const readEnterpriseDetailView = shape({
  name: text,
  admin: flag,
  links: list(
    shape({ org: text, active: flag, canApprove: flag, canDetach: flag, id: either(nil, text) }),
  ),
  teams: list(text),
  owners: optional(list(shape({ user: text, label: text, canRemove: flag }))),
  internalRepos: optional(list(shape({ owner: text, name: text, description: text }))),
  policy: optional(
    shape({
      allowInternalRepositories: flag,
      allowOutsideCollaborators: flag,
      maxBasePermission: one('none', 'read', 'write'),
    }),
  ),
})
export const readEnterpriseRosterMember = shape({
  org: text,
  user: text,
  label: optional(text),
})

export type EnterpriseDetailView = Value<typeof readEnterpriseDetailView>
export type EnterpriseRosterMember = Value<typeof readEnterpriseRosterMember>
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
const candidate = shape({ user: text, label: text })
export const readCandidates = list(candidate)
export const readAffiliationCandidates = list(text)
export type EnterpriseTeamCandidate = Value<typeof candidate>
