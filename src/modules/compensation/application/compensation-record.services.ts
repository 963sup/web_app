import type { CatalogReader, JobReader } from '../../workforce/ports/workforce-job.ports'
import { decideCompensation, proposeCompensation } from '../domain/compensation-record.aggregates'
import type { Compensation } from '../domain/compensation-record.aggregates'
import type {
  CompensationAuthorization,
  CompensationStore,
} from '../ports/compensation-record.ports'
import type { SalaryBandStore } from '../ports/compensation-salary-band.ports'
import type { CompensationRatePort } from '../ports/compensation-rate.ports'

export function compensationOperations(
  store: CompensationStore & CatalogReader & JobReader,
  bands: SalaryBandStore,
  authorize: CompensationAuthorization,
  actorAccountId: string,
) {
  async function permit(
    organizationId: string,
    action: 'propose' | 'decide',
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
  async function resolve(
    input: Pick<
      Compensation,
      'organizationId' | 'accountId' | 'membershipRevision' | 'effectiveFrom'
    >,
  ) {
    const { organizationId: org, accountId, membershipRevision, effectiveFrom } = input
    const job = await store.basis(org, accountId, membershipRevision, effectiveFrom)
    if (!job) throw Error('No active classified assignment')
    const band = await bands.load(org, job.jobCode)
    if (!band || band.jobCode !== job.jobCode) throw Error('Invalid compensation reference')
    return { band, basis: job }
  }
  return {
    async propose(
      input: Omit<Compensation, 'approval' | 'band' | 'jobCode' | 'basis'>,
      at: number,
    ) {
      await permit(input.organizationId, 'propose', input.accountId, input.membershipRevision)
      const { band, basis } = await resolve(input)
      if (await store.load(input.id)) throw Error('Duplicate compensation')
      const { jobCode, ...snapshot } = basis
      const value = proposeCompensation(
        { ...input, jobCode, basis: snapshot },
        band,
        actorAccountId,
        at,
      )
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
        const { basis, band } = await resolve(value)
        if (
          basis.assignmentId !== value.basis.assignmentId ||
          basis.revision !== value.basis.revision ||
          basis.jobCode !== value.jobCode
        )
          throw Error('Stale assignment')
        if (band.versionId !== value.band.versionId) throw Error('Stale compensation proposal')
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
