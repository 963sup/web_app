import { expect, test } from 'vitest'
import { salaryBandVersionOperations } from '../../src/modules/operations/application/operations-salary-band-version.services'
import type { SalaryBandVersion } from '../../src/modules/operations/domain/operations-salary-band-version.aggregates'
import type { SalaryBand } from '../../src/modules/operations/domain/operations-salary-band.aggregates'
import type { CompensationStore } from '../../src/modules/operations/ports/operations-compensation.ports'
import { jobGrade } from '../../src/modules/operations/domain/operations-job-grade.aggregates'

test('a competing salary policy cannot overwrite a newer approved version', async () => {
  const versions = new Map<string, SalaryBandVersion>()
  let current: SalaryBand | null = null
  const store = {
    load: (id: string) => Promise.resolve(versions.get(id) ?? null),
    create: (v: SalaryBandVersion) => {
      versions.set(v.id, v)
    },
    save: (v: SalaryBandVersion) => {
      versions.set(v.id, v)
    },
  }
  const bands = {
    load: () => Promise.resolve(current),
    list: () => Promise.resolve(current ? [current] : []),
    save: (v: SalaryBand) => {
      current = v
    },
  }
  const grade = jobGrade({
    id: 'g',
    organizationId: 'o',
    code: 'G1',
    name: 'G1',
    rank: 1,
    description: '',
  })
  const grades: CompensationStore = {
    grade: () => Promise.resolve(grade),
    gradeByCode: () => Promise.resolve(grade),
    createGrade: () => {},
    load: () => Promise.resolve(null),
    create: () => {},
    save: () => {},
    versions: () => Promise.resolve([]),
    attendance: () => Promise.resolve(null),
  }
  const a = salaryBandVersionOperations(store, bands, grades, () => Promise.resolve(true), 'a')
  const b = salaryBandVersionOperations(store, bands, grades, () => Promise.resolve(true), 'b')
  const band = { organizationId: 'o', jobGradeId: 'g', minimum: 10, midpoint: 20, maximum: 30 }
  await a.propose('v1', band, 1)
  await a.propose('v2', { ...band, maximum: 40 }, 2)
  await b.decide('v2', 'approved', 3, 'ok')
  await expect(b.decide('v1', 'approved', 4, 'ok')).rejects.toThrow('Stale')
  expect(await bands.load()).toMatchObject({ versionId: 'v2', maximum: 40 })
})
