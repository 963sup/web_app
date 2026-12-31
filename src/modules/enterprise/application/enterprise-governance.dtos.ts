import { flag, one, optional, shape, text } from '../../../shared/primitives/schema'

export const enterpriseGovernance = shape(
  {
    op: one('enterprise'),
    action: one(
      'mine',
      'details',
      'roster',
      'create',
      'request',
      'approve',
      'detach',
      'policy',
      'addOwner',
      'removeOwner',
      'createTeam',
      'add',
      'drop',
      'affiliationCandidates',
      'teamCandidates',
    ),
    enterprise: optional(text),
    name: optional(text),
    org: optional(text),
    team: optional(text),
    target: optional(text),
    id: optional(text),
    allowInternalRepositories: optional(flag),
    allowOutsideCollaborators: optional(flag),
    maxBasePermission: optional(text),
  },
  true,
)
