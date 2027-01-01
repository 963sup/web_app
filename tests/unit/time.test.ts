import { expect, it } from 'vitest'
import { requestLeave } from '../../src/modules/leave/domain/leave-absence.policies'
import { planShift } from '../../src/modules/scheduling/domain/scheduling-shift.policies'
import {
  approvedTime,
  submitTime,
} from '../../src/modules/timesheet/domain/timesheet-timesheet.policies'
import { decideApproval } from '../../src/shared/kernel/approval'

const p = {
  id: 'entry',
  organizationId: 'alpha',
  membershipRevision: 'm1',
  accountId: 'member',
  startAt: 10,
  endAt: 20,
}
it('allows adjacent shifts, rejects overlapping shifts and invalid work intervals', () => {
  const first = planShift(p, 'eng', 'manager', [], [], 1)
  expect(() => planShift({ ...p, startAt: 19 }, 'eng', 'manager', [first], [], 1)).toThrow()
  expect(
    planShift({ ...p, startAt: 20, endAt: 30 }, 'eng', 'manager', [first], [], 1).startAt,
  ).toBe(20)
  for (const endAt of [0, 10, 10.2, 21, Infinity])
    expect(() => submitTime({ ...p, endAt }, '', '', [], [], 20)).toThrow()
  expect(() => requestLeave(p, 'annual', true, [p], 1)).toThrow()
})
it('only the exact approved paid absence can be claimed, once, in its own membership', async () => {
  const request = requestLeave(p, 'annual', true, [], 1)
  const leave = {
    ...request,
    approval: decideApproval(request.approval, 'approved', 'owner', 2, 'ok'),
  }
  for (const change of [
    { paid: false },
    { accountId: 'other' },
    { organizationId: 'beta' },
    { membershipRevision: 'm2' },
    { startAt: 11 },
    { endAt: 19 },
    { id: 'other' },
  ]) {
    expect(() => submitTime(p, p.id, '', [], [{ ...leave, ...change }], 20)).toThrow()
  }
  const sheet = submitTime(p, p.id, '', [], [leave], 20)
  expect(() => submitTime(p, p.id, '', [sheet], [leave], 20)).toThrow()
  const approved = {
    ...sheet,
    approval: decideApproval(sheet.approval, 'approved', 'owner', 21, 'ok'),
  }
  expect(await approvedTime(approved, () => Promise.resolve('m2'))).toBeNull()
  expect(await approvedTime(approved, () => Promise.resolve('m1'))).toEqual(approved)
})
