import {
  decideSalaryBand,
  proposeSalaryBand,
} from '../domain/compensation-salary-band-version.aggregates'
import type { SalaryBand } from '../domain/compensation-salary-band.aggregates'
import type { SalaryBandVersionStore } from '../ports/compensation-salary-band-version.ports'
import type { SalaryBandStore } from '../ports/compensation-salary-band.ports'
import type { CompensationStore } from '../ports/compensation-record.ports'

export function salaryBandVersionOperations(
  store: SalaryBandVersionStore,
  bands: SalaryBandStore,
  grades: CompensationStore,
  authorize: (org: string) => Promise<boolean>,
  actor: string,
) {
  return {
    async propose(id: string, band: Omit<SalaryBand, 'versionId'>, at: number) {
      if (!(await authorize(band.organizationId))) throw Error('Denied')
      const grade = await grades.grade(band.organizationId, band.jobGradeId)
      if (!grade || grade.archived || (await store.load(id)))
        throw Error('Invalid grade or version')
      const current = await bands.load(band.organizationId, band.jobGradeId)
      const value = proposeSalaryBand(id, band, current?.versionId ?? null, actor, at)
      store.create(value)
      return value
    },
    async decide(id: string, status: 'approved' | 'rejected', at: number, reason: string) {
      const value = await store.load(id)
      if (!value || !(await authorize(value.band.organizationId))) throw Error('Denied')
      const grade = await grades.grade(value.band.organizationId, value.band.jobGradeId)
      if (status === 'approved' && (!grade || grade.archived)) throw Error('Invalid grade')
      const next = decideSalaryBand(value, status, actor, at, reason)
      if (status === 'approved') {
        const current = await bands.load(value.band.organizationId, value.band.jobGradeId)
        if ((current?.versionId ?? null) !== value.baseVersionId)
          throw Error('Stale salary band proposal')
        bands.save(next.band)
      }
      store.save(next)
      return next
    },
  }
}
