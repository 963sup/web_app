/**
 * Read-only public port supplying completed attendance facts and qualification
 * revisions to payroll within the caller's shared transaction.
 */
type CompletedAttendanceFact = Readonly<{
  id: string
  organizationId: string
  accountId: string
  membershipRevision: string
  clockInAt: number
  clockOutAt: number
}>

export type AttendanceSettlementSource = {
  completed: (attendanceId: string) => Promise<CompletedAttendanceFact | null>
}
