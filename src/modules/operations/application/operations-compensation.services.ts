import { jobGrade } from '../domain/operations-job-grade.aggregates'
import {
  decideCompensation,
  proposeCompensation,
} from '../domain/operations-compensation.aggregates'
import type { Compensation } from '../domain/operations-compensation.aggregates'
import type { JobGrade } from '../domain/operations-job-grade.aggregates'
import type {
  CompensationAuthorization,
  CompensationStore,
} from '../ports/operations-compensation.ports'
import type { SalaryBandStore } from '../ports/operations-salary-band.ports'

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
  ) {
    if (
      !actorAccountId.trim() ||
      !(await authorize({
        actorAccountId,
        organizationId,
        action,
        ...(accountId ? { accountId } : {}),
      }))
    )
      throw Error('Denied')
  }
  return {
    async createGrade(input: Omit<JobGrade, 'archived'>) {
      const grade = jobGrade(input)
      await permit(grade.organizationId, 'grade')
      if (await store.grade(grade.organizationId, grade.code)) throw Error('Grade exists')
      store.createGrade(grade)
      return grade
    },
    async propose(input: Omit<Compensation, 'approval' | 'band'>, code: string, at: number) {
      await permit(input.organizationId, 'propose', input.accountId)
      const grade = await store.grade(input.organizationId, code)
      const band = await bands.load(input.organizationId, code)
      if (!grade || !band || (await store.load(input.id)))
        throw Error('Invalid compensation reference')
      const value = proposeCompensation(input, grade, band, actorAccountId, at)
      store.create(value)
      return value
    },
    async decide(id: string, status: 'approved' | 'rejected', at: number, reason: string) {
      const value = await store.load(id)
      if (!value) throw Error('Compensation not found')
      await permit(value.organizationId, 'decide', value.accountId)
      const versions = await store.versions(value.organizationId, value.accountId)
      if (
        status === 'approved' &&
        versions.some(
          (v) =>
            v.id !== id &&
            v.approval.status === 'approved' &&
            v.effectiveFrom === value.effectiveFrom,
        )
      )
        throw Error('Effective version conflict')
      const next = decideCompensation(value, status, actorAccountId, at, reason)
      store.save(next)
      return next
    },
  }
}
