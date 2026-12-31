import { expect, it } from 'vitest'
import { clockIn, clockOut } from '../../src/modules/attendance/domain/attendance-record.aggregates'
import { compensationRatePort } from '../../src/modules/compensation/application/compensation-record.services'
import {
  decideSettlement,
  proposeSettlement,
} from '../../src/modules/payroll/domain/payroll-settlement.aggregates'

const approved = {
  organizationId: 'o',
  id: 'pay',
  accountId: 'a',
  membershipRevision: 'm1',
  rate: 150,
  effectiveFrom: 10,
  assignmentId: 'job',
  jobCode: 'ENG11',
  policyId: 'p',
  actor: 'owner',
  consent: '',
  ended: false,
}
it('rejects windows crossing a pay change or end and isolates memberships', async () => {
  const port = compensationRatePort({
    rates: () =>
      Promise.resolve([
        { ...approved, effectiveFrom: 40, ended: true },
        { ...approved, effectiveFrom: 30, rate: 170 },
        approved,
      ]),
  })
  const read = (startAt: number, endAt: number, membershipRevision = 'm1') =>
    port.resolveForWindow({
      organizationId: 'o',
      accountId: 'a',
      membershipRevision,
      startAt,
      endAt,
    })
  expect(await read(10, 30)).toMatchObject({ rate: 150 })
  expect(await read(10, 31)).toBeNull()
  expect(await read(30, 40)).toMatchObject({ rate: 170 })
  expect(await read(40, 50)).toBeNull()
  expect(await read(10, 20, 'm2')).toBeNull()
})
it('prices completed attendance and requires independent approval', () => {
  const attendance = clockIn('at', 'o', 'a', 's', 'r', 10, 'm1')
  expect(() =>
    proposeSettlement('st', { ...attendance, clockOutAt: 5 }, approved, 'manager', 3600010),
  ).toThrow()
  const completed = clockOut(attendance, 3600010)
  const completedFact = {
    id: completed.id,
    organizationId: completed.organizationId,
    accountId: completed.accountId,
    membershipRevision: completed.membershipRevision,
    clockInAt: completed.clockInAt,
    clockOutAt: completed.clockOutAt!,
  }
  const settlement = proposeSettlement('st', completedFact, approved, 'manager', 3600010)
  expect(settlement.amount).toBe(150)
  expect(decideSettlement(settlement, 'approved', 'owner', 3600011, 'ok').approval.status).toBe(
    'approved',
  )
})

it('does not revive compensation after membership changes', () => {
  const attendance = clockOut(clockIn('at', 'o', 'a', 's', 'r', 10, 'm2'), 3600010)
  expect(() =>
    proposeSettlement(
      'st',
      {
        id: attendance.id,
        organizationId: attendance.organizationId,
        accountId: attendance.accountId,
        membershipRevision: attendance.membershipRevision,
        clockInAt: attendance.clockInAt,
        clockOutAt: attendance.clockOutAt!,
      },
      approved,
      'manager',
      3600010,
    ),
  ).toThrow()
})
