import type { Value } from '../../../shared/primitives/schema'
import { endpoint, flag, list, numeric, one, shape, text } from '../../../shared/primitives/schema'

const settlement = { organizationId: text, timesheetId: text }
const decision = {
  status: one('approved', 'rejected'),
  reason: text,
}
const change = shape({ id: text })

const payrollView = shape({
  settlementRows: list(
    shape({ timesheetId: text, label: text, amount: numeric, canDecide: flag, canPay: flag }),
  ),
  approvedTimesheets: list(shape({ id: text, label: text, startAt: numeric, endAt: numeric })),
})
export const payrollEndpoints = {
  payrollView: endpoint({ organizationId: text }, payrollView),
  proposeSettlement: endpoint(settlement, change),
  decideSettlement: endpoint({ ...settlement, ...decision }, change),
  paySettlement: endpoint(settlement, change),
}

export type PayrollViewProjection = Value<typeof payrollView>
