import { repositoryId } from '../../../../shared/kernel/repository-id'
import { invariant, timestamp, uuidV4 } from '../../../../shared/primitives/values'
import {
  budgetId,
  documentId,
  label,
  licenseId,
  uuid,
} from '../../domain/operations-resource.value-objects'
import { balance, money } from '../../domain/operations-money.value-objects'
import { period } from '../../domain/operations-effective-period.value-objects'
import { seatCount } from '../../domain/operations-license.aggregates'
import { content } from '../../domain/operations-document.aggregates'

type Row = Record<string, unknown>
export function named(id: string, r: Row) {
  invariant(id === r.id && typeof r.name === 'string' && label(r.name) === r.name)
  return r.name
}
export function windowOf(r: Row) {
  invariant(typeof r.start === 'number' && typeof r.end === 'number')
  return period(r.start, r.end)
}
export function revisionNumber(value: unknown, min = 0) {
  invariant(typeof value === 'number' && Number.isSafeInteger(value) && value >= min)
  return value
}
export function repoRef(value: unknown) {
  const ref = repositoryId(value)
  invariant(!ref.startsWith('legacy:personal:'))
  return ref
}
export function budget(id: string, r: Row) {
  const { amount, available, currency, closed } = r
  invariant(
    typeof amount === 'number' &&
      typeof available === 'number' &&
      available <= amount &&
      typeof currency === 'string' &&
      typeof closed === 'boolean' &&
      (!closed || available === amount),
  )
  return {
    id: budgetId(id),
    name: named(id, r),
    ...windowOf(r),
    ...money(amount, currency),
    available: balance(available, currency).amount,
    closed,
  }
}
export function funding(id: string, r: Row) {
  const { amount, currency, actor, at, releasedAt } = r
  invariant(
    id === r.id &&
      typeof amount === 'number' &&
      typeof currency === 'string' &&
      typeof actor === 'string' &&
      typeof at === 'number' &&
      typeof r.budget === 'string' &&
      (releasedAt === null || (typeof releasedAt === 'number' && releasedAt >= at)),
  )
  return {
    id: uuid(id),
    budget: budgetId(r.budget),
    repositoryId: repoRef(r.repositoryId),
    ...money(amount, currency),
    actor: uuidV4(actor),
    at: timestamp(at),
    releasedAt: releasedAt === null ? null : timestamp(releasedAt),
  }
}
export function document(id: string, r: Row) {
  invariant(typeof r.archived === 'boolean')
  return {
    id: documentId(id),
    name: named(id, r),
    repositoryId: repoRef(r.repositoryId),
    archived: r.archived,
    version: revisionNumber(r.version, 1),
  }
}
export function revision(id: string, r: Row) {
  const version = revisionNumber(r.version, 1)
  invariant(
    id === r.id &&
      typeof r.document === 'string' &&
      id === r.document + ':' + version &&
      typeof r.body === 'string' &&
      typeof r.actor === 'string' &&
      typeof r.at === 'number',
  )
  return {
    id,
    version,
    document: documentId(r.document),
    body: content(r.body),
    actor: uuidV4(r.actor),
    at: timestamp(r.at),
  }
}
export function license(id: string, r: Row) {
  const { seats, terminated } = r
  invariant(
    typeof seats === 'number' &&
      typeof terminated === 'boolean' &&
      r.holders &&
      typeof r.holders === 'object' &&
      !Array.isArray(r.holders),
  )
  const holders: Record<string, string> = {}
  for (const [user, ref] of Object.entries(r.holders)) {
    invariant(typeof ref === 'string')
    holders[uuidV4(user)] = ref === 'original' ? ref : uuidV4(ref)
  }
  invariant(Object.keys(holders).length <= (terminated ? 0 : seats))
  return {
    id: licenseId(id),
    name: named(id, r),
    seats: seatCount(seats),
    terminated,
    holders,
    ...windowOf(r),
  }
}
export function replay(key: string, r: Row) {
  invariant(
    typeof r.intent === 'string' &&
      typeof r.id === 'string' &&
      typeof r.actor === 'string' &&
      key.startsWith(uuidV4(r.actor) + ':'),
  )
  return { id: uuid(r.id), intent: r.intent }
}
