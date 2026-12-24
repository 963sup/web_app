import type { OrganizationId } from './login.vo'
import type { Teams } from './team.repository'
import type { Membership } from './membership.aggregate'
import type { Invitation } from './invitation.aggregate'

import type { Organization } from './organization.aggregate'

export type Registry = {
  teams: (org: string) => Teams
  load: (org: OrganizationId) => Promise<Organization | undefined>
  handleTaken: (org: OrganizationId) => Promise<boolean>
  claimHandle: (org: OrganizationId) => void
  member: (org: string, user: string) => Promise<Membership | undefined>
  invitation: (org: string, target: string) => Promise<Invitation | undefined>
  save: (value: Organization) => void
  join: (value: Membership) => void
  remove: (org: string, user: string) => void
  send: (value: Invitation) => void
  list: (key: 'org' | 'userId', value: string, cursor: string) => Promise<Array<Membership>>
  invites: (key: 'org' | 'target', value: string, cursor: string) => Promise<Array<Invitation>>
}
