import { either, numeric, one, shape, text } from '../primitives/schema'
import type { Value } from '../primitives/schema'
import { decideApproval, requestApproval } from './approval'

export const interval = { startAt: numeric, endAt: numeric }
export const period = {
  ...interval,
  id: text,
  organizationId: text,
  accountId: text,
  membershipRevision: text,
}
const base = { requestedAt: numeric, requestedBy: text }
export const reviewed = {
  ...period,
  approval: either(
    shape({ ...base, status: one('pending') }),
    shape({
      ...base,
      status: one('approved', 'rejected'),
      decidedBy: text,
      decidedAt: numeric,
      reason: text,
    }),
  ),
}
const readPeriod = shape(period)
export type WorkPeriod = Value<typeof readPeriod>
type Window = Pick<WorkPeriod, 'startAt' | 'endAt'>
export function overlaps(a: Window, b: Window) {
  return a.startAt < b.endAt && b.startAt < a.endAt
}
export function validatePeriod(p: WorkPeriod) {
  if (
    !readPeriod(p) ||
    !p.accountId ||
    !p.membershipRevision ||
    !Number.isSafeInteger(p.startAt) ||
    !Number.isSafeInteger(p.endAt) ||
    p.startAt < 0 ||
    p.endAt > 8640000000000000 ||
    p.startAt >= p.endAt
  )
    throw Error('Invalid interval')
}
const readReview = shape(reviewed)
export function validateReview(p: Value<typeof readReview>) {
  const a = p.approval
  if (a.requestedBy !== p.accountId) throw Error('Invalid requester')
  const request = requestApproval(a.requestedBy, a.requestedAt)
  if (a.status !== 'pending') decideApproval(request, a.status, a.decidedBy, a.decidedAt, a.reason)
}
