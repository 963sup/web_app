import { clockIn, clockOut, transferAttendance } from '../domain/operations-attendance.aggregates'
import type { AttendanceAuthorization, AttendanceStore } from '../ports/operations-attendance.ports'

export function attendanceOperations(
  store: AttendanceStore,
  accountId: string,
  authorize: AttendanceAuthorization,
) {
  async function permit(
    action: 'clockIn' | 'transfer' | 'clockOut',
    organizationId: string,
    repositoryId: string,
  ) {
    if (
      !accountId.trim() ||
      !(await authorize({ action, accountId, organizationId, repositoryId }))
    )
      throw Error('Denied')
  }
  async function active() {
    const attendance = await store.active(accountId)
    if (!attendance) throw Error('No active attendance')
    return attendance
  }
  return {
    async clockIn(
      id: string,
      organizationId: string,
      segmentId: string,
      repositoryId: string,
      at: number,
      membershipRevision: string,
    ) {
      await permit('clockIn', organizationId, repositoryId)
      if (await store.active(accountId)) throw Error('Already clocked in')
      const attendance = clockIn(
        id,
        organizationId,
        accountId,
        segmentId,
        repositoryId,
        at,
        membershipRevision,
      )
      store.create(attendance)
      return attendance
    },
    async transfer(segmentId: string, repositoryId: string, at: number) {
      const attendance = await active()
      await permit('transfer', attendance.organizationId, repositoryId)
      const next = transferAttendance(attendance, segmentId, repositoryId, at)
      store.save(next)
      return next
    },
    async clockOut(at: number) {
      const attendance = await active()
      await permit('clockOut', attendance.organizationId, attendance.segments.at(-1)!.repositoryId)
      const next = clockOut(attendance, at)
      store.save(next)
      return next
    },
  }
}
