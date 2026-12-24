import { describe, expect, it } from 'vitest'
import { jobGrade } from '../../src/modules/operations/domain/operations-job-grade.aggregates'
import {
  decideCompensation,
  proposeCompensation,
} from '../../src/modules/operations/domain/operations-compensation.aggregates'
import {
  clockIn,
  clockOut,
} from '../../src/modules/operations/domain/operations-attendance.aggregates'
import {
  decideSettlement,
  proposeSettlement,
} from '../../src/modules/operations/domain/operations-settlement.aggregates'

const grade = jobGrade({
  id: 'g',
  organizationId: 'o',
  code: 'G1',
  name: 'Junior',
  rank: 1,
  description: '',
})
const band = {
  organizationId: 'o',
  jobGradeId: 'g',
  versionId: 'v1',
  minimum: 100,
  midpoint: 150,
  maximum: 200,
}
const input = {
  id: 'c',
  organizationId: 'o',
  accountId: 'a',
  membershipRevision: 'm1',
  jobGradeId: 'g',
  rate: 150,
  effectiveFrom: 10,
}

describe('compensation domain', () => {
  it('rejects out-of-band rates and self approval', () => {
    expect(() => proposeCompensation({ ...input, rate: 201 }, grade, band, 'manager', 0)).toThrow()
    const pending = proposeCompensation(input, grade, band, 'manager', 0)
    expect(() => decideCompensation(pending, 'approved', 'manager', 1, 'ok')).toThrow()
  })
  it('prices completed attendance and requires independent approval', () => {
    const pending = proposeCompensation(input, grade, band, 'manager', 0)
    const approved = decideCompensation(pending, 'approved', 'owner', 1, 'ok')
    const attendance = clockIn('at', 'o', 'a', 's', 'r', 10, 'm1')
    expect(() => proposeSettlement('st', attendance, approved, 'manager', 3600010)).toThrow()
    const completed = clockOut(attendance, 3600010)
    expect(() => proposeSettlement('st', completed, pending, 'manager', 3600010)).toThrow()
    const settlement = proposeSettlement('st', completed, approved, 'manager', 3600010)
    expect(settlement.amount).toBe(150)
    expect(decideSettlement(settlement, 'approved', 'owner', 3600011, 'ok').approval.status).toBe(
      'approved',
    )
  })
})

it('does not revive compensation after membership changes', () => {
  const approved = decideCompensation(
    proposeCompensation(input, grade, band, 'manager', 0),
    'approved',
    'owner',
    1,
    'ok',
  )
  const attendance = clockOut(clockIn('at', 'o', 'a', 's', 'r', 10, 'm2'), 3600010)
  expect(() => proposeSettlement('st', attendance, approved, 'manager', 3600010)).toThrow()
})
