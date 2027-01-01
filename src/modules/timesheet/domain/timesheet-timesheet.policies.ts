import { overlaps, validatePeriod } from '../../../shared/kernel/work-period'
import type { WorkPeriod } from '../../../shared/kernel/work-period'
import { requestApproval } from '../../../shared/kernel/approval'
import type { Approval } from '../../../shared/kernel/approval'

type Sheet = WorkPeriod & { approval: Approval }
type Leave = Sheet & { paid: boolean }
export function submitTime(
  p: WorkPeriod,
  leaveId: string,
  note: string,
  sheets: Array<Sheet>,
  absences: Array<Leave>,
  now: number,
) {
  validatePeriod(p)
  if (p.endAt > now || sheets.some((s) => s.approval.status !== 'rejected' && overlaps(p, s)))
    throw Error('Time conflict')
  const matches = absences.filter((s) => s.approval.status !== 'rejected' && overlaps(p, s))
  const leave = matches[0]
  if (
    leaveId
      ? matches.length !== 1 ||
        leave.id !== leaveId ||
        !leave.paid ||
        leave.approval.status !== 'approved' ||
        leave.startAt !== p.startAt ||
        leave.endAt !== p.endAt ||
        leave.membershipRevision !== p.membershipRevision ||
        leave.organizationId !== p.organizationId ||
        leave.accountId !== p.accountId
      : matches.length
  )
    throw Error('Leave conflict')
  return { ...p, leaveId, note: note.trim(), approval: requestApproval(p.accountId, now) }
}
export async function approvedTime(
  sheet: Sheet | null,
  current: (user: string) => Promise<string | null>,
) {
  return sheet?.approval.status === 'approved' &&
    sheet.membershipRevision === (await current(sheet.accountId))
    ? sheet
    : null
}
