type AttendanceSegment = Readonly<{
  id: string
  repositoryId: string
  startedAt: number
  endedAt?: number
}>
export type Attendance = Readonly<{
  id: string
  organizationId: string
  accountId: string
  membershipRevision: string
  clockInAt: number
  clockOutAt?: number
  segments: ReadonlyArray<AttendanceSegment>
}>
function segment(id: string, repositoryId: string, at: number): AttendanceSegment {
  if (!id.trim() || !repositoryId.trim() || !Number.isSafeInteger(at) || at < 0)
    throw Error('Invalid segment')
  return { id, repositoryId, startedAt: at }
}
export function clockIn(
  id: string,
  organizationId: string,
  accountId: string,
  segmentId: string,
  repositoryId: string,
  at: number,
  membershipRevision: string,
): Attendance {
  if (!membershipRevision.trim() || !id.trim() || !organizationId.trim() || !accountId.trim())
    throw Error('Invalid attendance')
  return {
    id,
    organizationId,
    accountId,
    membershipRevision,
    clockInAt: at,
    segments: [segment(segmentId, repositoryId, at)],
  }
}
function endSegment(attendance: Attendance, at: number) {
  const current = attendance.segments.at(-1)
  if (
    attendance.clockOutAt !== undefined ||
    !current ||
    current.endedAt !== undefined ||
    !Number.isSafeInteger(at) ||
    at < current.startedAt
  )
    throw Error('Invalid attendance transition')
  return [...attendance.segments.slice(0, -1), { ...current, endedAt: at }]
}
export function transferAttendance(
  attendance: Attendance,
  segmentId: string,
  repositoryId: string,
  at: number,
): Attendance {
  if (
    attendance.segments.some((item) => item.id === segmentId) ||
    attendance.segments.at(-1)?.repositoryId === repositoryId
  )
    throw Error('Invalid transfer')
  return {
    ...attendance,
    segments: [...endSegment(attendance, at), segment(segmentId, repositoryId, at)],
  }
}
export function clockOut(attendance: Attendance, at: number): Attendance {
  return { ...attendance, clockOutAt: at, segments: endSegment(attendance, at) }
}
