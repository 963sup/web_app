import type { OrganizationId } from './organization-login.value-objects'
import type { Teams } from './organization-team.repositories'
import type { Membership } from './organization-membership.aggregates'
import type { Invitation } from './organization-invitation.aggregates'

import type { Organization } from './organization-organization.aggregates'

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
