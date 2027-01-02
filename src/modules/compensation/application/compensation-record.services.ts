import { availablePositions, parseJob } from '../../../shared/kernel/job-code'
import type { CatalogEntry } from '../../../shared/kernel/job-code'
import type { CompensationStore } from '../ports/compensation-record.ports'
import type { CompensationRatePort } from '../ports/compensation-rate.ports'
import { allowance, assignmentRate, ratesFor } from '../domain/compensation-policy.aggregates'
import type { Policy } from '../domain/compensation-policy.aggregates'

export function activePolicy(policies: ReadonlyArray<Policy>) {
  const approved = policies.filter((v) => v.approval.status === 'approved')
  const replaced = new Set(approved.map((v) => v.previous))
  const heads = approved.filter((v) => !replaced.has(v.id))
  if (approved.length && heads.length !== 1) throw Error('Policy conflict')
  return heads.at(0)
}
export async function assignmentPay(
  store: CompensationStore,
  actor: string,
  job: {
    org: string
    user: string
    membership: string
    id: string
    jobCode: string
    secondary?: Array<string> | undefined
    start: number
    end: number
  },
  quote?: { policyId: string; previousRate: number; rate: number; consent: string },
) {
  const { org, user, membership, id, jobCode, start, end } = job
  const policy = activePolicy(await store.policies(org))
  if (!policy) {
    if (quote || job.secondary?.length) throw Error('Stale policy')
    return
  }
  const previous = (await store.rates(org, user)).find((v) => v.membershipRevision === membership)
  const at = end || start
  if (previous && previous.effectiveFrom >= at) throw Error('Rate conflict')
  if (end) {
    if (!previous) return
    if (previous.ended || previous.assignmentId !== id) throw Error('Assignment conflict')
    store.append({
      ...previous,
      id: crypto.randomUUID(),
      effectiveFrom: end,
      ended: true,
      actor,
      consent: '',
    })
    return
  }
  const breakdown = assignmentRate(
    policy,
    jobCode,
    job.secondary,
    previous?.ended ? [] : previous?.components?.map((x) => x.jobCode),
  )
  const { rate } = breakdown
  if (
    !quote ||
    quote.policyId !== policy.id ||
    quote.previousRate !== (previous?.rate ?? 0) ||
    quote.rate !== rate
  )
    throw Error('Stale pay preview')
  if (rate < quote.previousRate && !quote.consent.trim()) throw Error('Consent required')
  store.append({
    organizationId: org,
    accountId: user,
    membershipRevision: membership,
    id: crypto.randomUUID(),
    assignmentId: id,
    jobCode,
    ...breakdown,
    policyId: policy.id,
    effectiveFrom: start,
    actor,
    consent: quote.consent.trim(),
    ended: false,
  })
}
export function compensationRatePort(
  store: Pick<CompensationStore, 'rates'>,
): CompensationRatePort {
  return {
    async resolveForWindow({ organizationId, accountId, membershipRevision, startAt, endAt }) {
      const versions = (await store.rates(organizationId, accountId)).filter(
        (v) => v.membershipRevision === membershipRevision,
      )
      const effective = versions.find((v) => v.effectiveFrom <= startAt)
      if (
        !effective ||
        effective.ended ||
        versions.some((v) => v.effectiveFrom > startAt && v.effectiveFrom < endAt)
      )
        return null
      const { id, rate, effectiveFrom } = effective
      return { id, organizationId, accountId, membershipRevision, rate, effectiveFrom }
    },
  }
}
export function matrix(policy: Policy, catalog: ReadonlyArray<CatalogEntry>) {
  const families = new Map(policy.bases.map((b) => [b.family, ratesFor(policy, b.family)]))
  return availablePositions(catalog, '')
    .filter((r) => families.has(parseJob(r.code + '1').family))
    .flatMap((r) =>
      Array.from({ length: r.maxGrade }, (_, i) => {
        const jobCode = r.code + (i + 1)
        const rate = families.get(parseJob(jobCode).family)?.(jobCode)
        if (!rate) throw Error('Missing rate')
        const rule = policy.bases.find((b) => b.family === parseJob(jobCode).family)
        return {
          jobCode,
          rate,
          ...(rule?.allowSecondary && rule.secondaryBps !== undefined
            ? { allowance: allowance(rate, rule.secondaryBps) }
            : {}),
        }
      }),
    )
}
export async function assignmentPreview(
  store: CompensationStore,
  org: string,
  catalog: ReadonlyArray<CatalogEntry>,
  membership: (user: string) => Promise<string | null>,
) {
  const policy = activePolicy(await store.policies(org))
  if (!policy) return {}
  const latest = new Map<string, { membershipRevision: string; rate: number }>()
  for (const rate of await store.rates(org))
    if (!latest.has(rate.accountId)) latest.set(rate.accountId, rate)
  const previousRates = await Promise.all(
    [...latest].map(async ([user, previous]) =>
      (await membership(user)) === previous.membershipRevision
        ? { user, rate: previous.rate }
        : null,
    ),
  )
  return {
    policyId: policy.id,
    quotes: matrix(policy, catalog),
    previousRates: previousRates.filter((r) => r !== null),
  }
}
