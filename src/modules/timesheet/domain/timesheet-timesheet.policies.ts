import { overlaps, validatePeriod } from '../../../shared/kernel/work-period'
import type { WorkPeriod } from '../../../shared/kernel/work-period'
import { decideApproval, requestApproval } from '../../../shared/kernel/approval'
import type { Approval } from '../../../shared/kernel/approval'

type Review = WorkPeriod & { approval: Approval; note: string }
type Absence = WorkPeriod & { approval: Approval; paid: boolean; scopes?: Array<string> }
type Shift = WorkPeriod & { cancelled: boolean; team: string }
type Work = WorkPeriod & {
  segments: ReadonlyArray<{ startedAt: number; endedAt?: number; repositoryId: string }>
}
type Status = 'approved' | 'rejected' | 'missing' | 'pending' | 'blocked' | 'unpaid'
type Line = WorkPeriod & { status: Status; detail: string; review?: Review; scopes?: Array<string> }
function same(a: WorkPeriod, b: WorkPeriod) {
  return (
    a.organizationId === b.organizationId &&
    a.accountId === b.accountId &&
    a.membershipRevision === b.membershipRevision
  )
}
function remaining(p: WorkPeriod, away: Array<Absence>) {
  let cursor = p.startAt
  const result: Array<WorkPeriod> = []
  for (const a of away) {
    if (cursor < a.startAt) result.push({ ...p, startAt: cursor, endAt: a.startAt })
    cursor = Math.max(a.endAt, cursor)
  }
  if (cursor < p.endAt) result.push({ ...p, startAt: cursor })
  return result
}
const minute = (at: number) => Math.floor(at / 60000)

export function deriveTime(
  org: string,
  now: number,
  work: Array<Work>,
  shifts: Array<Shift>,
  leave: Array<Absence>,
  reviews: Array<Review>,
) {
  const lines: Array<Line> = []
  const decisions = new Map(reviews.map((r) => [r.id, r]))
  function add(
    p: WorkPeriod,
    kind: string,
    status: Status,
    detail: string,
    scopes?: Array<string>,
  ) {
    validatePeriod(p)
    const id = kind + '-' + p.id + '-' + p.startAt + '-' + p.endAt
    const review = decisions.get(id)
    if (review) {
      if (!same(p, review) || review.startAt !== p.startAt || review.endAt !== p.endAt)
        throw Error('Invalid exception')
      if (status === 'pending' || status === 'missing') {
        status = review.approval.status
        if (review.note) detail += ' · ' + review.note
        if (review.approval.status !== 'pending') detail += ' · ' + review.approval.reason
      }
    }
    lines.push({
      id,
      organizationId: org,
      accountId: p.accountId,
      membershipRevision: p.membershipRevision,
      startAt: p.startAt,
      endAt: p.endAt,
      status,
      detail,
      review,
      ...(scopes && { scopes }),
    })
  }
  const plans = shifts.filter((s) => !s.cancelled && s.organizationId === org)
  const away = leave
    .filter((l) => l.organizationId === org && l.approval.status !== 'rejected')
    .sort((a, b) => a.startAt - b.startAt)
  for (const l of away)
    if (l.approval.status === 'approved' && l.endAt <= now)
      add(l, 'leave', l.paid ? 'approved' : 'unpaid', l.paid ? '有薪假' : '無薪假', l.scopes)
  for (const a of work) {
    if (a.organizationId !== org || a.endAt > now || a.endAt === a.startAt) continue
    const conflicts = away.filter((l) => same(a, l) && overlaps(a, l))
    if (conflicts.some((l) => l.approval.status === 'pending')) {
      add(a, 'work', 'blocked', '重疊假單待審')
      continue
    }
    const plan = plans.find((s) => same(a, s) && overlaps(s, a))
    const normal =
      plan &&
      minute(plan.startAt) === minute(a.startAt) &&
      minute(plan.endAt) === minute(a.endAt) &&
      !conflicts.length
    const parts = remaining(a, conflicts)
    if (!parts.length) add(a, 'work', 'blocked', '出勤與核准假期重疊，未重複計薪')
    for (const part of parts) {
      const segments = a.segments.filter(
        (s) => s.startedAt < part.endAt && s.endedAt !== undefined && s.endedAt > part.startAt,
      )
      const allocation =
        segments.length < 2
          ? ''
          : ' · 場域分段（分鐘）' +
            segments
              .map((s) =>
                Number(
                  (
                    (Math.min(part.endAt, s.endedAt!) - Math.max(part.startAt, s.startedAt)) /
                    60000
                  ).toFixed(2),
                ),
              )
              .join(' / ')
      const detail = normal
        ? '出勤'
        : conflicts.length
          ? '出勤已扣除重疊假期'
          : !plan
            ? '未排班出勤'
            : minute(a.endAt) > minute(plan.endAt)
              ? '超出班次'
              : '出勤與班次不符'
      add(part, 'work', normal ? 'approved' : 'pending', detail + allocation)
    }
  }
  for (const s of plans) {
    if (
      s.endAt > now ||
      work.some((a) => same(s, a) && overlaps(s, a)) ||
      away.some((l) => same(s, l) && overlaps(s, l))
    )
      continue
    add(s, 'miss', 'missing', '缺少打卡 · ' + s.team)
  }
  return lines
}
export function reviewException(
  line: Line | undefined,
  actor: string,
  now: number,
  input:
    | { action: 'requestCorrection'; reason: string }
    | { action: 'decideTime'; reason: string; status: 'approved' | 'rejected' },
): Review {
  if (!line || !input.reason.trim() || input.reason.length > 200) throw Error('Invalid exception')
  const { id, organizationId, accountId, membershipRevision, startAt, endAt, review } = line
  const approval = review?.approval ?? requestApproval(accountId, now)
  const base = { id, organizationId, accountId, membershipRevision, startAt, endAt }
  if (input.action === 'requestCorrection') {
    if (line.status !== 'missing' || actor !== accountId) throw Error('Denied')
    return { ...base, note: input.reason.trim(), approval }
  }
  if (line.status !== 'pending') throw Error('Denied')
  return {
    ...base,
    note: review?.note ?? '',
    approval: decideApproval(approval, input.status, actor, now, input.reason),
  }
}
