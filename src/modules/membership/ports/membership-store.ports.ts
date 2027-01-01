import type { Membership } from '../domain/membership-organization.aggregates'

export type MembershipStore = {
  member: (org: string, user: string) => Promise<Membership | undefined>
  join: (value: Membership) => void
  remove: (org: string, user: string) => void
  list: (key: 'org' | 'userId', value: string, cursor: string) => Promise<Array<Membership>>
}
