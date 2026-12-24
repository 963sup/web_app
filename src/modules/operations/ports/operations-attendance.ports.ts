import type { Attendance } from '../domain/operations-attendance.aggregates'

export type AttendanceStore = {
  active: (accountId: string) => Promise<Attendance | null>
  create: (attendance: Attendance) => void
  save: (attendance: Attendance) => void
}
export type AttendanceAuthorization = (request: {
  action: 'clockIn' | 'transfer' | 'clockOut'
  accountId: string
  organizationId: string
  repositoryId: string
}) => Promise<boolean>
