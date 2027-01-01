import { endpoint, list, numeric, one, shape, text } from '../../../shared/primitives/schema'
import type { Commands, Value } from '../../../shared/primitives/schema'

const permission = one(
  'scheduling.manage',
  'leave.approve',
  'timesheet.approve',
  'workforce.manage',
  'compensation.manage',
  'compensation.approve',
  'payroll.manage',
  'payroll.approve',
  'finance.pay',
)
export type Permission = Value<typeof permission>
export const teamPermissions: ReadonlyArray<Permission> = [
  'scheduling.manage',
  'leave.approve',
  'timesheet.approve',
]
const fields = { kind: one('user', 'team', 'maintainer'), subject: text, scope: text, permission }
const grant = shape(fields, true)
export type Grant = Value<typeof grant>
export const grants = shape({ revision: numeric, items: list(grant) }, true)
const choice = shape({ key: text, label: text })
const view = shape({
  revision: numeric,
  items: list(grant),
  users: list(choice),
  uncovered: list(permission),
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
