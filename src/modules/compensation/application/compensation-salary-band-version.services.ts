import {
  decideSalaryBand,
  proposeSalaryBand,
} from '../domain/compensation-salary-band-version.aggregates'
import type { SalaryBand } from '../domain/compensation-salary-band.aggregates'
import type { SalaryBandVersionStore } from '../ports/compensation-salary-band-version.ports'
import type { SalaryBandStore } from '../ports/compensation-salary-band.ports'
import type { CatalogReader } from '../../workforce/ports/workforce-job.ports'

export function salaryBandVersionOperations(
  store: SalaryBandVersionStore,
  bands: SalaryBandStore,
  jobs: CatalogReader,
  authorize: (org: string) => Promise<boolean>,
  actor: string,
) {
  return {
    async propose(id: string, band: Omit<SalaryBand, 'versionId'>, at: number) {
      if (!(await authorize(band.organizationId))) throw Error('Denied')
      if (!(await jobs.available(band.organizationId, band.jobCode)) || (await store.load(id)))
        throw Error('Invalid job or version')
      const current = await bands.load(band.organizationId, band.jobCode)
      const value = proposeSalaryBand(id, band, current?.versionId ?? null, actor, at)
      store.create(value)
      return value
    },
    async decide(id: string, status: 'approved' | 'rejected', at: number, reason: string) {
      const value = await store.load(id)
      if (!value || !(await authorize(value.band.organizationId))) throw Error('Denied')
      const next = decideSalaryBand(value, status, actor, at, reason)
      if (status === 'approved') {
        const { organizationId: org, jobCode } = value.band
        if (!(await jobs.available(org, jobCode))) throw Error('Invalid job')
        const current = await bands.load(org, jobCode)
        if ((current?.versionId ?? null) !== value.baseVersionId)
          throw Error('Stale salary band proposal')
        bands.save(next.band)
      }
      store.save(next)
      return next
    },
  }
}
