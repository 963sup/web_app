import type {
  GradeReader,
  JobReader,
} from '../../src/modules/workforce/ports/workforce-grade.ports'
import { describe, expect, it } from 'vitest'
import { clockIn, clockOut } from '../../src/modules/attendance/domain/attendance-record.aggregates'
import {
  compensationOperations,
  compensationRatePort,
} from '../../src/modules/compensation/application/compensation-record.services'
import { jobGrade } from '../../src/modules/workforce/domain/workforce-job-grade.aggregates'
import {
  decideCompensation,
  proposeCompensation,
} from '../../src/modules/compensation/domain/compensation-record.aggregates'
import type { Compensation } from '../../src/modules/compensation/domain/compensation-record.aggregates'
import type { SalaryBand } from '../../src/modules/compensation/domain/compensation-salary-band.aggregates'
import type { CompensationStore } from '../../src/modules/compensation/ports/compensation-record.ports'
import {
  decideSettlement,
  proposeSettlement,
} from '../../src/modules/payroll/domain/payroll-settlement.aggregates'

const grade = jobGrade({
  id: 'g',
  organizationId: 'o',
  code: 'G1',
  name: 'Junior',
  rank: 1,
  description: '',
})
const band: SalaryBand = {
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

function makeCompensationStore(
  initial: ReadonlyArray<Compensation> = [],
): CompensationStore & GradeReader & JobReader {
  const records = new Map(initial.map((entry) => [entry.id, entry]))
  return {
    basis: () =>
      Promise.resolve({
        assignmentId: 'job',
        position: 'QA',
        title: 'QA',
        revision: 1,
        familyId: '',
        jobGradeId: grade.id,
      }),
    familyExists: () => Promise.resolve(true),
    requirements: () => Promise.resolve([]),
    grade: () => Promise.resolve(grade),

    load: (id) => Promise.resolve(records.get(id) ?? null),
    create: (value) => {
      records.set(value.id, value)
    },
    save: (value) => {
      records.set(value.id, value)
    },
    versions: (org, account) =>
      Promise.resolve(
        [...records.values()].filter(
          (entry) => entry.organizationId === org && entry.accountId === account,
        ),
      ),
  }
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

  it('rejects stale salary band versions, denied members, and resolves rate windows', async () => {
    const records = makeCompensationStore()
    let activeBand: SalaryBand = band
    const bandStore = {
      policy: () => Promise.resolve({ family: false, version: '' }),
      activate: () => {},
      load: () => Promise.resolve(activeBand),
      list: () => Promise.resolve([activeBand]),
      save: (next: SalaryBand) => {
        activeBand = next
      },
    }
    const denied = compensationOperations(records, bandStore, () => Promise.resolve(false), 'owner')
    await expect(denied.propose(input, 0)).rejects.toThrow('Denied')

    const manager = compensationOperations(
      records,
      bandStore,
      () => Promise.resolve(true),
      'manager',
    )
    const owner = compensationOperations(records, bandStore, () => Promise.resolve(true), 'owner')
    await manager.propose(input, 0)
    activeBand = { ...band, versionId: 'v2' }
    await expect(owner.decide('c', 'approved', 1, 'stale')).rejects.toThrow(
      'Stale compensation proposal',
    )

    await manager.propose({ ...input, id: 'c2' }, 2)
    const approved = await owner.decide('c2', 'approved', 3, 'ok')
    const port = compensationRatePort(records)
    expect(
      await port.resolveForWindow({
        organizationId: 'o',
        accountId: 'a',
        membershipRevision: 'm1',
        startAt: 10,
        endAt: 3600010,
      }),
    ).toMatchObject({ id: approved.id, rate: 150 })
    expect(
      await port.resolveForWindow({
        organizationId: 'o',
        accountId: 'a',
        membershipRevision: 'm2',
        startAt: 10,
        endAt: 3600010,
      }),
    ).toBeNull()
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
