import { expect, it } from 'vitest'
import {
  deriveTime,
  reviewException,
} from '../../src/modules/timesheet/domain/timesheet-timesheet.policies'
import { proposeSettlement } from '../../src/modules/payroll/domain/payroll-settlement.aggregates'
import { planShift } from '../../src/modules/scheduling/domain/scheduling-shift.policies'
import { requestLeave } from '../../src/modules/leave/domain/leave-absence.policies'
import { decideApproval } from '../../src/shared/kernel/approval'

const p = {
  id: 'a',
  organizationId: 'org',
  membershipRevision: 'v1',
  accountId: 'member',
  startAt: 3600000,
  endAt: 7200000,
}
const shift = planShift(p, 'eng', 'owner', [], [], 1)
const work = {
  ...p,
  segments: [
    { startedAt: p.startAt, endedAt: 5000000, repositoryId: 'r1' },
    { startedAt: 5000000, endedAt: p.endAt, repositoryId: 'r2' },
  ],
}
const requested = requestLeave(p, 'holiday', true, [], 1)
const paid = {
  ...requested,
  approval: decideApproval(requested.approval, 'approved', 'owner', 2, 'ok'),
}
const at = 9000000
const rate = { ...p, id: 'rate', effectiveFrom: 1, rate: 300 }
const decision = { action: 'decideTime', reason: 'ok', status: 'approved' } as const
it('prices one continuous shift across repository transfers and never rounds actual time up', () => {
  const [line] = deriveTime('org', at, [work], [shift], [], [])
  expect(line.status).toBe('approved')
  expect(proposeSettlement(line.id, line, rate, 'finance', at).amount).toBe(300)
  expect(() => reviewException(line, 'owner', at, decision)).toThrow()
  const [late] = deriveTime('org', at, [{ ...work, startAt: p.startAt + 30000 }], [shift], [], [])
  expect(late.status).toBe('approved')
  expect(proposeSettlement(late.id, late, rate, 'finance', at).durationMs).toBe(3570000)
  expect(() => planShift(p, 'eng', 'owner', [shift], [], 1)).toThrow()
  expect(() => requestLeave(p, 'x', true, [p], 1)).toThrow()
})
it('never pays a plan or open attendance and requires an independent correction', () => {
  expect(deriveTime('org', at, [{ ...work, endAt: at + 1 }], [shift], [], [])).toEqual([])
  const [missing] = deriveTime('org', at, [], [shift], [], [])
  expect(missing.status).toBe('missing')
  expect(() => reviewException(missing, 'owner', at, decision)).toThrow()
  const claim = reviewException(missing, 'member', at, {
    action: 'requestCorrection',
    reason: 'missed',
  })
  const [pending] = deriveTime('org', at, [], [shift], [], [claim])
  expect(() => reviewException(pending, 'member', at, decision)).toThrow()
  const review = reviewException(pending, 'owner', at, decision)
  expect(deriveTime('org', at, [], [shift], [], [review])[0].status).toBe('approved')
})
it('isolates scope and revision, flags unscheduled, early and overtime windows', () => {
  expect(deriveTime('other', at, [work], [shift], [paid], [])).toEqual([])
  for (const plan of [
    { ...shift, accountId: 'other' },
    { ...shift, membershipRevision: 'v2' },
    { ...shift, organizationId: 'beta' },
    { ...shift, cancelled: true },
    { ...shift, endAt: p.endAt + 60000 },
    { ...shift, endAt: p.endAt - 60000 },
  ]) {
    const [line] = deriveTime('org', at, [work], [plan], [], [])
    expect(line.status).toBe('pending')
    const review = reviewException(line, 'owner', at, decision)
    expect(deriveTime('org', at, [work], [plan], [], [review])[0].status).toBe('approved')
  }
})
it('keeps pending and unpaid leave out of payroll and subtracts overlapping paid leave', () => {
  expect(deriveTime('org', at, [work], [shift], [requested], [])[0].status).toBe('blocked')
  expect(deriveTime('org', at, [], [], [{ ...paid, paid: false }], [])[0].status).toBe('unpaid')
  expect(deriveTime('org', 1, [], [], [paid], [])).toEqual([])
  const parts = deriveTime(
    'org',
    at,
    [work],
    [shift],
    [{ ...paid, startAt: 4500000, endAt: 6300000 }],
    [],
  )
  expect(parts.map((s) => s.status)).toEqual(['approved', 'pending', 'pending'])
  expect(parts.reduce((total, r) => total + r.endAt - r.startAt, 0)).toBe(3600000)
})
