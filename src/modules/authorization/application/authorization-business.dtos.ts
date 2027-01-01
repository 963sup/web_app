import { endpoint, list, numeric, one, shape, text } from '../../../shared/primitives/schema'
import type { Commands, Value } from '../../../shared/primitives/schema'

export const teamPermissions = ['scheduling.manage', 'leave.approve', 'timesheet.approve'] as const
const permission = one(
  ...teamPermissions,
  'workforce.manage',
  'compensation.manage',
  'compensation.approve',
  'payroll.manage',
  'payroll.approve',
  'finance.pay',
)
export type Permission = Value<typeof permission>
export const supportsTeam = one(...teamPermissions)
const grant = shape(
  { kind: one('user', 'team', 'maintainer'), subject: text, scope: text, permission },
  true,
)
export type Grant = Value<typeof grant>
export const grants = shape({ revision: numeric, items: list(grant) }, true)
const choice = shape({ key: text, label: text })
const view = shape({
  revision: numeric,
  items: list(grant),
  users: list(choice),
  teams: list(choice),
})
export type GrantView = Value<typeof view>
export const businessEndpoints = {
  grantView: endpoint({ organizationId: text }, view),
  changeGrant: endpoint(
    { organizationId: text, revision: numeric, operation: one('grant', 'revoke'), grant },
    shape({ revision: numeric }),
  ),
}
export type GrantChange = Commands<typeof businessEndpoints, never, 'changeGrant'>
export type BusinessAuthority = { can: (permission: Permission, scopes?: Array<string>) => boolean }
