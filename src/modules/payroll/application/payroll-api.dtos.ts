import { endpoint, one, shape, text } from '../../../shared/primitives/schema'

const settlement = { organizationId: text, attendanceId: text }
const decision = {
  status: one('approved', 'rejected'),
  reason: text,
}
const change = shape({ id: text })

export const payrollEndpoints = {
  proposeSettlement: endpoint(settlement, change),
  decideSettlement: endpoint({ ...settlement, ...decision }, change),
  paySettlement: endpoint(settlement, change),
}

export type PayrollViewProjection = Readonly<{
  settlementRows: ReadonlyArray<
    Readonly<{
      attendanceId: string
      label: string
      amount: number
      canDecide: boolean
      canPay: boolean
    }>
  >
  completedAttendances: ReadonlyArray<
    Readonly<{
      id: string
      label: string
      clockInAt: number
      clockOutAt: number
    }>
  >
}>
