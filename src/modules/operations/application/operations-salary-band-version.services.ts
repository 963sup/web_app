import {
  decideSalaryBand,
  proposeSalaryBand,
} from '../domain/operations-salary-band-version.aggregates'
import type { SalaryBand } from '../domain/operations-salary-band.aggregates'
import type { SalaryBandVersionStore } from '../ports/operations-salary-band-version.ports'
import type { SalaryBandStore } from '../ports/operations-salary-band.ports'
import type { CompensationStore } from '../ports/operations-compensation.ports'

export function salaryBandVersionOperations(
  store: SalaryBandVersionStore,
  bands: SalaryBandStore,
  grades: CompensationStore,
  authorize: (org: string) => Promise<boolean>,
  actor: string,
) {
  return {
    async propose(id: string, band: SalaryBand, at: number) {
      if (!(await authorize(band.organizationId))) throw Error('Denied')
      const grade = await grades.grade(band.organizationId, band.level)
      if (!grade || grade.archived || (await store.load(id)))
        throw Error('Invalid grade or version')
      const value = proposeSalaryBand(id, band, actor, at)
      store.create(value)
      return value
    },
    async decide(id: string, status: 'approved' | 'rejected', at: number, reason: string) {
      const value = await store.load(id)
      if (!value || !(await authorize(value.band.organizationId))) throw Error('Denied')
      const grade = await grades.grade(value.band.organizationId, value.band.level)
      if (status === 'approved' && (!grade || grade.archived)) throw Error('Invalid grade')
      const next = decideSalaryBand(value, status, actor, at, reason)
      if (status === 'approved') bands.save(next.band)
      store.save(next)
      return next
    },
  }
}
