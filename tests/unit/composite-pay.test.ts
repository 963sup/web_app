import { positions } from '../../src/modules/workforce/application/workforce-position.commands'
import type { Staffing } from '../../src/modules/workforce/application/workforce-position.commands'
import type { Assignment } from '../../src/modules/workforce/ports/workforce-position.ports'
import { expect, test } from 'vitest'
import { checkPromotion } from '../../src/shared/kernel/job-code'
import {
  assignmentRate,
  hourlyRate,
  validateRules,
} from '../../src/modules/compensation/domain/compensation-policy.aggregates'
import type { Policy } from '../../src/modules/compensation/domain/compensation-policy.aggregates'
import {
  assignmentPay,
  compensationRatePort,
} from '../../src/modules/compensation/application/compensation-record.services'
import {
  executeCompensation,
  payView,
} from '../../src/modules/compensation/application/compensation-compensation.commands'
import type { Rate } from '../../src/modules/compensation/ports/compensation-record.ports'

const bases = ['CON', 'HSE', 'SUP', 'ADM', 'QAC'].map((family, i) => ({
  family,
  base: 200,
  positionBps: 2500,
  gradeBps: 500,
  allowSecondary: true,
  secondaryBps: [2000, 2000, 3000, 1000, 2000][i],
}))
test('five grids and two independently rounded duties', () => {
  for (const { family } of bases)
    for (let p = 1; p <= 9; p++)
      for (let g = 1; g <= 9; g++) {
        expect(hourlyRate({ bases }, family + p + g)).toBe(
          Math.round(200 * 1.25 ** (p - 1) * 1.05 ** (g - 1)),
        )
      }
  expect(assignmentRate({ bases }, 'CON31', ['ADM21', 'QAC21']).rate * 160).toBe(62080)
  expect(assignmentRate({ bases }, 'ADM31', ['CON31', 'HSE31']).rate).toBe(439)
  expect(assignmentRate({ bases }, 'QAC31', ['SUP21']).rate).toBe(388)
  expect(assignmentRate({ bases }, 'CON31', ['ADM21']).rate * 160).toBe(54080)
  for (const codes of [['CON11'], ['ADM11', 'ADM21'], ['ADM11', 'QAC11', 'SUP11'], ['BAD11']])
    expect(() => assignmentRate({ bases }, 'CON31', codes)).toThrow()
  for (const secondaryBps of [1, -500, 10500, NaN])
    expect(() => validateRules({ bases: [{ ...bases[0], secondaryBps }] })).toThrow()
})
test('promotion restarts at one without salary protection', () => {
  expect(() => checkPromotion('CON39', 'CON41')).not.toThrow()
  expect(() => checkPromotion('CON39', 'CON45')).toThrow()
  expect(() => checkPromotion('CON39', 'CON51')).toThrow()
  expect(() => checkPromotion('CON39', 'ADM55')).not.toThrow()
  expect(hourlyRate({ bases }, 'CON41') - hourlyRate({ bases }, 'CON39')).toBe(-71)
})
test('approval, disabled duties, stale review, consent and historical windows', async () => {
  const records: Array<Rate> = []
  const policies: Array<Policy> = [
    {
      id: 'v1',
      organizationId: 'org',
      bases,
      previous: '',
      consent: '',
      approval: {
        status: 'approved',
        requestedBy: 'a',
        requestedAt: 1,
        decidedBy: 'b',
        decidedAt: 2,
        reason: 'ok',
      },
    },
  ]
  const job = {
    id: 'id',
    user: 'u',
    org: 'org',
    membership: 'm',
    start: 10,
    end: 0,
    jobCode: 'CON31',
    secondary: ['ADM21'],
  }
  const store = {
    policies: () => Promise.resolve(policies),
    rates: () => Promise.resolve(records),
    append: (rate: Rate) => {
      records.unshift(rate)
    },
    save: (p: Policy) => {
      const old = policies.findIndex((v) => v.id === p.id)
      if (old < 0) policies.push(p)
      else policies[old] = p
    },
    catalog: () =>
      Promise.resolve(
        bases.map((b) => ({
          code: b.family,
          name: b.family,
          maxGrade: 0,
          active: true,
          revision: 1,
        })),
      ),
    basis: () =>
      Promise.resolve({
        assignmentId: 'id',
        jobCode: job.jobCode,
        secondary: job.secondary,
        title: 'job',
        revision: 1,
      }),
  }
  const quote = { rate: 338, previousRate: 0, policyId: 'v1', consent: '' }
  await expect(assignmentPay(store, 'a', job, { ...quote, rate: 313 })).rejects.toThrow('Stale')
  await assignmentPay(store, 'a', job, quote)
  const access = {
    scope: (x: string) => x,
    staffing: () => Promise.resolve(['u']),
    membership: () => Promise.resolve('m'),
    role: () => Promise.resolve(null),
    organizations: () => Promise.resolve([]),
    teams: () => Promise.resolve([]),
    team: () => Promise.resolve(null),
  }
  const eligible = () => Promise.resolve(true),
    rights = { can: () => true }
  const next = bases.map((b) => ({ ...b, allowSecondary: false }))
  expect(() => assignmentRate({ bases: next }, job.jobCode, job.secondary)).toThrow()
  const { id } = await executeCompensation(
    { action: 'proposePolicy', organizationId: 'org', previous: 'v1', bases: next },
    store,
    access,
    eligible,
    'a',
    11,
    rights,
  )
  const { pay } = await payView(store, 'org', access, eligible, 12, 'b')
  const decision = {
    action: 'decidePolicy' as const,
    status: 'approved' as const,
    reason: 'approved',
    organizationId: 'org',
    id,
    review: pay,
    consent: 'ref',
  }
  const approve = (actor: string, input = decision) =>
    executeCompensation(input, store, access, eligible, actor, 20, rights)
  await expect(approve('a')).rejects.toThrow('approval')
  await expect(approve('b', { ...decision, review: [] })).rejects.toThrow('Stale')
  const paid = records[0]
  records[0] = { ...paid, components: [] }
  await expect(approve('b')).rejects.toThrow('Secondary disabled')
  records[0] = paid
  await expect(approve('b', { ...decision, consent: '' })).rejects.toThrow('Consent')
  expect(records).toHaveLength(1)
  await approve('b')
  expect(records).toMatchObject([
    { rate: 313, consent: 'ref', components: [{ amount: 0 }] },
    { rate: 338, components: [{ amount: 25 }] },
  ])
  const read = (startAt: number, endAt: number) =>
    compensationRatePort(store).resolveForWindow({
      organizationId: 'org',
      accountId: 'u',
      membershipRevision: 'm',
      startAt,
      endAt,
    })
  expect(await read(10, 20)).toMatchObject({ rate: 338 })
  expect(await read(10, 21)).toBeNull()
  expect(await read(20, 21)).toMatchObject({ rate: 313 })
})
test('assignment revisions require direct membership and preserve the prior duty set', async () => {
  const user = crypto.randomUUID(),
    history: Array<Assignment> = []
  const catalog = bases.flatMap(({ family }) =>
    [family, family + '1', family + '2'].map((code) => ({
      code,
      name: code,
      maxGrade: code === family ? 0 : 9,
      active: true,
      org: 'org',
      revision: 1,
    })),
  )
  const unused = (): never => {
    throw Error('Unexpected call')
  }
  const store: Staffing['store'] = {
    catalog: () => Promise.resolve(catalog),
    availableTeams: unused,
    staffing: (code) => Promise.resolve(code.toLowerCase()),
    configureTeam: unused,
    saveEntry: unused,
    active: unused,
    direct: (team) => Promise.resolve(team !== 'sup'),
    departments: unused,
    history: unused,
    current: () => Promise.resolve(history[0]),
    primary: () => Promise.resolve(history[0]?.id ?? null),
    receipt: () => Promise.resolve(null),
    commit: (_key, _signature, job, prior) => {
      if (prior) history[0] = prior
      history.unshift(job)
    },
  }
  const staff: Staffing = {
    store,
    rights: { can: () => true },
    access: {
      scope: (x) => x,
      membership: () => Promise.resolve('m'),
      role: () => Promise.resolve('owner'),
      organizations: unused,
      teams: unused,
      team: unused,
    },
    directory: { displayUser: unused },
    eligible: () => Promise.resolve(true),
    pay: () => Promise.resolve(),
    audit: () => {},
  }
  const create = {
    op: 'positions' as const,
    org: 'org',
    user,
    team: 'con',
    key: crypto.randomUUID(),
    jobCode: 'CON19',
  }
  await expect(
    positions(staff, 'owner', { ...create, action: 'assign', secondary: ['SUP11'] }, 10),
  ).rejects.toThrow('Direct team')
  await positions(staff, 'owner', { ...create, action: 'assign', secondary: ['ADM11'] }, 10)
  const move = {
    ...create,
    action: 'transfer' as const,
    assignmentId: history[0].id,
    key: crypto.randomUUID(),
    reason: 'change',
  }
  await positions(staff, 'owner', { ...move, secondary: ['QAC11'] }, 20)
  expect(history).toMatchObject([
    { secondary: ['QAC11'], revision: 2 },
    { secondary: ['ADM11'], end: 20 },
  ])
  await expect(positions(staff, 'owner', move, 30)).rejects.toThrow('Assignment conflict')
  await positions(
    staff,
    'owner',
    { ...move, key: crypto.randomUUID(), assignmentId: history[0].id, secondary: [] },
    30,
  )
  expect(history[0].secondary).toBeUndefined()
})
