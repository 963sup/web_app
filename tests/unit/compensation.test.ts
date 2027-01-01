import { expect, it } from 'vitest'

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
it('prices approved timesheets and requires independent approval', () => {
  const completedFact = {
    id: 'at',
    organizationId: 'o',
    accountId: 'a',
    membershipRevision: 'm1',
    startAt: 10,
    endAt: 3600010,
  }
  expect(() =>
    proposeSettlement('st', { ...completedFact, endAt: 5 }, approved, 'manager', 3600010),
  ).toThrow()
  const settlement = proposeSettlement('st', completedFact, approved, 'manager', 3600010)
  expect(settlement.amount).toBe(150)
  expect(decideSettlement(settlement, 'approved', 'owner', 3600011, 'ok').approval.status).toBe(
    'approved',
  )
})

it('does not revive compensation after membership changes', () => {
  expect(() =>
    proposeSettlement(
      'st',
      {
        id: 'at',
        organizationId: 'o',
        accountId: 'a',
        membershipRevision: 'm2',
        startAt: 10,
        endAt: 3600010,
      },
      approved,
      'manager',
      3600010,
    ),
  ).toThrow()
})
