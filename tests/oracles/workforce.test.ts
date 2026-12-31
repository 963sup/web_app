import { availablePositions, parseJob } from '../../src/shared/kernel/job-code'
import { classification } from '../../src/modules/workforce/domain/workforce-job.aggregates'
import { expect, test } from 'vitest'
import { salaryBandVersionOperations } from '../../src/modules/compensation/application/compensation-salary-band-version.services'
import type { SalaryBandVersion } from '../../src/modules/compensation/domain/compensation-salary-band-version.aggregates'
import type { SalaryBand } from '../../src/modules/compensation/domain/compensation-salary-band.aggregates'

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
  const jobs = { available: () => Promise.resolve(true) }
  const a = salaryBandVersionOperations(store, bands, jobs, () => Promise.resolve(true), 'a')
  const b = salaryBandVersionOperations(store, bands, jobs, () => Promise.resolve(true), 'b')
  const band = { organizationId: 'o', jobCode: 'ENG11', minimum: 10, midpoint: 20, maximum: 30 }
  await a.propose('v1', band, 1)
  await a.propose('v2', { ...band, maximum: 40 }, 2)
  await b.decide('v2', 'approved', 3, 'ok')
  await expect(b.decide('v1', 'approved', 4, 'ok')).rejects.toThrow('Stale')
  expect(await bands.load()).toMatchObject({ versionId: 'v2', maximum: 40 })
})

test('the catalog and the server admit the same job codes', () => {
  const family = { code: 'ENG', active: true, revision: 1, name: '工程', maxGrade: 0 }
  const role = { ...family, code: 'ENG3', name: '資深', maxGrade: 2 }
  const catalog = [family, role]
  expect(parseJob('ENG32')).toEqual({ family: 'ENG', position: 'ENG3', grade: 2 })
  for (const code of ['ENG3', 'ENG30', 'ENG02', 'ENG123', 'ENG-32', 'eng32', '32', ' ENG32'])
    expect(() => parseJob(code)).toThrow()
  expect(availablePositions(catalog, 'ENG')).toEqual([role])
  expect(availablePositions(catalog, 'HR')).toEqual([])
  expect(classification(catalog, 'ENG32')).toEqual({ title: role.name, familyName: family.name })
  for (const code of ['ENG33', 'ENG41', 'HR32']) expect(classification(catalog, code)).toBeNull()
  for (const disabled of [role, family]) {
    const next = catalog.map((e) => (e === disabled ? { ...e, active: false } : e))
    expect(availablePositions(next, '')).toEqual([])
    expect(classification(next, 'ENG32')).toBeNull()
  }
})
