import { overlaps, validatePeriod } from '../../../shared/kernel/work-period'
import type { WorkPeriod } from '../../../shared/kernel/work-period'
import { requestApproval } from '../../../shared/kernel/approval'

export function requestLeave(
  p: WorkPeriod,
  category: string,
  paid: boolean,
  blocked: Array<WorkPeriod>,
  now: number,
) {
  validatePeriod(p)
  if (blocked.some((s) => overlaps(p, s))) throw Error('Leave conflict')
  return { ...p, category: category.trim(), paid, approval: requestApproval(p.accountId, now) }
}
