import { jobGrade } from '../domain/compensation-job-grade.aggregates'
import { decideCompensation, proposeCompensation } from '../domain/compensation-record.aggregates'
import type { Compensation } from '../domain/compensation-record.aggregates'
import type { JobGrade } from '../domain/compensation-job-grade.aggregates'
import type {
  CompensationAuthorization,
  CompensationStore,
} from '../ports/compensation-record.ports'
import type { SalaryBandStore } from '../ports/compensation-salary-band.ports'
import type { CompensationRatePort } from '../ports/compensation-rate.ports'

export function compensationOperations(
  store: CompensationStore,
  bands: SalaryBandStore,
  authorize: CompensationAuthorization,
  actorAccountId: string,
) {
  async function permit(
    organizationId: string,
    action: 'grade' | 'propose' | 'decide',
    accountId?: string,
    membershipRevision?: string,
  ) {
    if (
      !actorAccountId.trim() ||
      !(await authorize({
        actorAccountId,
        organizationId,
        action,
        ...(accountId ? { accountId, membershipRevision } : {}),
      }))
    )
      throw Error('Denied')
  }
  return {
    async createGrade(input: Omit<JobGrade, 'archived'>) {
      const grade = jobGrade(input)
      await permit(grade.organizationId, 'grade')
      if (await store.gradeByCode(grade.organizationId, grade.code)) throw Error('Grade exists')
      store.createGrade(grade)
      return grade
    },
    async propose(input: Omit<Compensation, 'approval' | 'band'>, at: number) {
      await permit(input.organizationId, 'propose', input.accountId, input.membershipRevision)
      const grade = await store.grade(input.organizationId, input.jobGradeId)
      const band = await bands.load(input.organizationId, input.jobGradeId)
      if (!grade || !band || (await store.load(input.id)))
        throw Error('Invalid compensation reference')
      const value = proposeCompensation(input, grade, band, actorAccountId, at)
      store.create(value)
      return value
    },
    async decide(id: string, status: 'approved' | 'rejected', at: number, reason: string) {
      const value = await store.load(id)
      if (!value) throw Error('Compensation not found')
      await permit(value.organizationId, 'decide', value.accountId, value.membershipRevision)
      const versions = await store.versions(value.organizationId, value.accountId)
      if (
        status === 'approved' &&
        versions.some(
          (v) =>
            v.id !== id &&
            v.membershipRevision === value.membershipRevision &&
            v.approval.status === 'approved' &&
            v.effectiveFrom === value.effectiveFrom,
        )
      )
        throw Error('Effective version conflict')
      if (status === 'approved') {
        const band = await bands.load(value.organizationId, value.jobGradeId)
        if (band?.versionId !== value.band.versionId) throw Error('Stale compensation proposal')
      }
      const next = decideCompensation(value, status, actorAccountId, at, reason)
      store.save(next)
      return next
    },
  }
}

export function compensationRatePort(store: CompensationStore): CompensationRatePort {
  return {
    async resolveForWindow({ organizationId, accountId, membershipRevision, startAt, endAt }) {
      const versions = (await store.versions(organizationId, accountId))
        .filter(
          (v) => v.approval.status === 'approved' && v.membershipRevision === membershipRevision,
        )
        .sort((a, b) => b.effectiveFrom - a.effectiveFrom)
      const effective = versions.find((v) => v.effectiveFrom <= startAt)
      if (!effective || versions.some((v) => v.effectiveFrom > startAt && v.effectiveFrom < endAt))
        return null
      return {
        id: effective.id,
        organizationId: effective.organizationId,
        accountId: effective.accountId,
        membershipRevision: effective.membershipRevision,
        rate: effective.rate,
        effectiveFrom: effective.effectiveFrom,
      }
    },
  }
}
