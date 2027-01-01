import type { OrganizationId } from './organization-login.value-objects'
import type { TeamDirectory } from '../../team/contracts'
import type { MembershipStore } from '../../membership/contracts'
import type { Invitation } from './organization-invitation.aggregates'

import type { Organization } from './organization-organization.aggregates'

export type Registry = TeamDirectory &
  MembershipStore & {
    load: (org: OrganizationId) => Promise<Organization | undefined>
    invitation: (org: string, target: string) => Promise<Invitation | undefined>
    save: (value: Organization) => void
    send: (value: Invitation) => void
    invites: (key: 'org' | 'target', value: string, cursor: string) => Promise<Array<Invitation>>
  }
