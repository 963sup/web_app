import {
  decideSalaryBand,
  proposeSalaryBand,
} from '../domain/compensation-salary-band-version.aggregates'
import type { SalaryBand } from '../domain/compensation-salary-band.aggregates'
import type { SalaryBandVersionStore } from '../ports/compensation-salary-band-version.ports'
import type { SalaryBandStore } from '../ports/compensation-salary-band.ports'
import type { GradeReader } from '../../workforce/ports/workforce-grade.ports'

export function salaryBandVersionOperations(
  store: SalaryBandVersionStore,
  bands: SalaryBandStore,
  grades: GradeReader,
  authorize: (org: string) => Promise<boolean>,
  actor: string,
) {
  return {
    async propose(id: string, band: Omit<SalaryBand, 'versionId'>, at: number, activate = false) {
      if (!(await authorize(band.organizationId))) throw Error('Denied')
      const grade = await grades.grade(band.organizationId, band.jobGradeId)
      if (!grade || grade.archived || (await store.load(id)))
        throw Error('Invalid grade or version')
      if (band.familyId && !(await grades.familyExists(band.organizationId, band.familyId)))
        throw Error('Invalid family')
      const policy = await bands.policy(band.organizationId)
      if (activate && policy.family === !!band.familyId) throw Error('Already active')
      const current = await bands.load(band.organizationId, band.jobGradeId, band.familyId)
      const value = proposeSalaryBand(id, band, current?.versionId ?? null, actor, at)
      const proposal = activate ? { ...value, activateFrom: policy.version } : value
      store.create(proposal)
      return proposal
    },
    async decide(id: string, status: 'approved' | 'rejected', at: number, reason: string) {
      const value = await store.load(id)
      if (!value || !(await authorize(value.band.organizationId))) throw Error('Denied')
      const grade = await grades.grade(value.band.organizationId, value.band.jobGradeId)
      if (status === 'approved' && (!grade || grade.archived)) throw Error('Invalid grade')
      const next = decideSalaryBand(value, status, actor, at, reason)
      if (status === 'approved') {
        const { organizationId: org, familyId, jobGradeId } = value.band
        if (familyId && !(await grades.familyExists(org, familyId))) throw Error('Invalid family')
        const current = await bands.load(org, jobGradeId, familyId)
        if ((current?.versionId ?? null) !== value.baseVersionId)
          throw Error('Stale salary band proposal')
        if (value.activateFrom !== undefined) {
          const policy = await bands.policy(org)
          if (policy.version !== value.activateFrom || policy.family === !!familyId)
            throw Error('Stale mode')
          const available = [...(await bands.list(org)), next.band]
          for (const job of await grades.requirements(org)) {
            if (
              !job.jobGradeId ||
              (familyId && !job.familyId) ||
              !available.some(
                (b) =>
                  b.jobGradeId === job.jobGradeId &&
                  b.familyId === (familyId ? job.familyId : undefined),
              )
            )
              throw Error('Incomplete salary matrix')
          }
          bands.activate(org, { family: !!familyId, version: id })
        }
        bands.save(next.band)
      }
      store.save(next)
      return next
    },
  }
}
