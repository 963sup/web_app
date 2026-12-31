import { decideApproval, requestApproval } from '../domain/compensation-approval.value-objects'
import { hourlyRate, validateRules } from '../domain/compensation-policy.aggregates'
import type { Policy } from '../domain/compensation-policy.aggregates'
import type { CompensationStore } from '../ports/compensation-record.ports'
import type { JobReader } from '../../workforce/ports/workforce-job.ports'
import type { OrganizationAccess } from '../../organization/ports/organization-access.ports'
import type { PayCommand } from './compensation-api.dtos'
import { activePolicy, matrix } from './compensation-record.services'
import type { CatalogEntry } from '../../../shared/kernel/job-code'

type Store = CompensationStore &
  JobReader & { catalog: (org: string) => Promise<ReadonlyArray<CatalogEntry>> }

function project(v: Policy, catalog: ReadonlyArray<CatalogEntry>) {
  const { id, previous, bases, positionBps, gradeBps } = v
  return {
    id,
    previous,
    bases,
    positionBps,
    gradeBps,
    rates: matrix(v, catalog),
    requestedBy: v.approval.requestedBy,
  }
}
async function people(
  store: Store,
  org: string,
  access: OrganizationAccess,
  eligible: (user: string) => Promise<boolean>,
  now: number,
) {
  const rates = await store.rates(org)
  if (!access.staffing) throw Error('Missing staffing')
  const { users } = await access.staffing(org)
  const rows = await Promise.all(
    users.map(async (accountId) => {
      const revision = await access.membership(org, accountId)
      if (!revision || !(await eligible(accountId))) return null
      const job = await store.basis(org, accountId, revision, now)
      if (!job) return null
      const previous = rates.find(
        (r) => r.accountId === accountId && r.membershipRevision === revision,
      )
      return {
        accountId,
        title: job.title,
        assignmentId: job.assignmentId,
        jobCode: job.jobCode,
        rate: previous?.rate ?? 0,
        membershipRevision: revision,
        at: previous?.effectiveFrom ?? 0,
      }
    }),
  )
  return rows.filter((r) => r !== null).sort((a, b) => a.accountId.localeCompare(b.accountId))
}
export async function payView(
  store: Store,
  org: string,
  access: OrganizationAccess,
  eligible: (user: string) => Promise<boolean>,
  now: number,
  actor: string,
) {
  const policies = await store.policies(org)
  const current = activePolicy(policies)
  const catalog = await store.catalog(org)
  const roster = await people(store, org, access, eligible, now)
  const pay = roster.map(({ accountId, assignmentId, jobCode, rate }) => ({
    accountId,
    assignmentId,
    jobCode,
    rate,
  }))
  const jobs = new Map(roster.map((r) => [r.accountId, { jobCode: r.jobCode, title: r.title }]))
  return {
    jobs,
    ...(current ? { policy: project(current, catalog) } : {}),
    pendingPolicies: policies
      .filter((v) => v.approval.status === 'pending' && v.approval.requestedBy !== actor)
      .map((v) => project(v, catalog)),
    pay,
  }
}

export async function executeCompensation(
  input: PayCommand,
  store: Store,
  access: OrganizationAccess,
  eligible: (user: string) => Promise<boolean>,
  actor: string,
  now: number,
) {
  const org = access.scope(input.organizationId)
  if ((await access.role(org, actor)) !== 'owner') throw Error('Denied')
  const policies = await store.policies(org),
    current = activePolicy(policies)
  const previous = current?.id ?? ''
  if (input.action === 'decidePolicy' && input.status === 'rejected') {
    const v = policies.find((p) => p.id === input.id)
    if (!v) throw Error('Unknown policy')
    store.save({
      ...v,
      approval: decideApproval(v.approval, input.status, actor, now, input.reason),
    })
    return { id: v.id }
  }
  const rules = input.action === 'proposePolicy' ? input : policies.find((p) => p.id === input.id)
  if (!rules || rules.previous !== previous) throw Error('Stale policy')
  validateRules(rules)
  const families = (await store.catalog(org)).filter((e) => !e.maxGrade && e.active)
  if (
    families.length !== rules.bases.length ||
    !families.every((e) => rules.bases.some((b) => b.family === e.code))
  )
    throw Error('Family coverage changed')
  if (input.action === 'proposePolicy') {
    const { bases, positionBps, gradeBps } = input,
      id = crypto.randomUUID()
    store.save({
      id,
      bases,
      positionBps,
      gradeBps,
      organizationId: org,
      previous,
      consent: '',
      approval: requestApproval(actor, now),
    })
    return { id }
  }
  if (!('approval' in rules)) throw Error('Unknown policy')
  const approval = decideApproval(rules.approval, input.status, actor, now, input.reason)
  const rows = await people(store, org, access, eligible, now)
  if (rows.length !== input.review.length) throw Error('Stale review')
  const consent = input.consent.trim()
  for (const [i, row] of rows.entries()) {
    const seen = input.review[i]
    if (
      row.accountId !== seen.accountId ||
      row.assignmentId !== seen.assignmentId ||
      row.jobCode !== seen.jobCode ||
      row.rate !== seen.rate ||
      row.at >= now
    )
      throw Error('Stale review')
    const rate = hourlyRate(rules, row.jobCode)
    if (rate < row.rate && !consent) throw Error('Consent required')
    if (rate !== row.rate)
      store.append({
        id: crypto.randomUUID(),
        organizationId: org,
        accountId: row.accountId,
        membershipRevision: row.membershipRevision,
        assignmentId: row.assignmentId,
        jobCode: row.jobCode,
        policyId: rules.id,
        rate,
        effectiveFrom: now,
        actor,
        consent: rate < row.rate ? consent : '',
        ended: false,
      })
  }
  store.save({ ...rules, approval, consent })
  return { id: rules.id }
}
