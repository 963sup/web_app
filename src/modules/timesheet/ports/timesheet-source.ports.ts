import type { WorkPeriod } from '../../../shared/kernel/work-period'

export type TimesheetSource = { approved: (id: string) => Promise<WorkPeriod | null> }
