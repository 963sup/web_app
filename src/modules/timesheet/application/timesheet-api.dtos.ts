import { endpoint, flag, list, one, shape, text } from '../../../shared/primitives/schema'
import type { Commands, Value } from '../../../shared/primitives/schema'
import { interval } from '../../../shared/kernel/work-period'

const decision = {
  organizationId: text,
  id: text,
  status: one('approved', 'rejected'),
  reason: text,
}
const section = one('scheduling', 'leave', 'timesheet')
const view = shape({
  members: list(shape({ accountId: text, label: text, team: text })),
  rows: list(
    shape({
      ...interval,
      id: text,
      label: text,
      detail: text,
      status: one(
        'missing',
        'blocked',
        'unpaid',
        'planned',
        'away',
        'pending',
        'approved',
        'rejected',
      ),
      canDecide: flag,
      canCancel: flag,
      canCorrect: flag,
    }),
  ),
})
const changed = shape({ id: text })
export const timeEndpoints = {
  planShift: endpoint({ organizationId: text, ...interval, team: text, accountId: text }, changed),
  cancelShift: endpoint({ organizationId: text, id: text }, changed),
  requestLeave: endpoint(
    { organizationId: text, ...interval, paid: flag, category: text },
    changed,
  ),
  decideLeave: endpoint(decision, changed),
  timeView: endpoint({ organizationId: text, section }, view),
  requestCorrection: endpoint({ organizationId: text, id: text, reason: text }, changed),
  decideTime: endpoint(decision, changed),
}
export type TimeView = Value<typeof view>
export type Section = Value<typeof section>
export type TimeCommand = Exclude<Commands<typeof timeEndpoints, never>, { action: 'timeView' }>
