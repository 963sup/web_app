import { overlaps, validatePeriod } from '../../../shared/kernel/work-period'
import type { WorkPeriod } from '../../../shared/kernel/work-period'

export function planShift(
  p: WorkPeriod,
  team: string,
  actor: string,
  shifts: Array<WorkPeriod & { cancelled: boolean }>,
  leave: Array<WorkPeriod>,
  now: number,
) {
  validatePeriod(p)
  if (
    p.startAt < now ||
    shifts.some((s) => !s.cancelled && overlaps(p, s)) ||
    leave.some((s) => overlaps(p, s))
  )
    throw Error('Shift conflict')
  return { ...p, team, createdBy: actor, cancelled: false }
}
