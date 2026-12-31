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

export type LocationEvidence = Readonly<{
  latitude: number
  longitude: number
  accuracy: number
  capturedAt: number
}>
export type LocationPolicy = Readonly<{
  mode: 'unrestricted' | 'location_required' | 'geofence_required'
  latitude?: number
  longitude?: number
  radius?: number
  maxAccuracy: number
  address?: string
}>

function locationEvidence(raw: unknown, now: number): LocationEvidence {
  if (!raw || typeof raw !== 'object') throw Error('Location required')
  const { latitude, longitude, accuracy, capturedAt } = raw as LocationEvidence
  if (
    !Number.isFinite(latitude) ||
    Math.abs(latitude) > 90 ||
    !Number.isFinite(longitude) ||
    Math.abs(longitude) > 180 ||
    !Number.isFinite(accuracy) ||
    accuracy < 0 ||
    !Number.isSafeInteger(capturedAt) ||
    capturedAt < now - 60000 ||
    capturedAt > now + 10000
  )
    throw Error('Invalid location')
  return { latitude, longitude, accuracy, capturedAt }
}

export function validateLocationPolicy(raw: unknown): LocationPolicy {
  if (!raw || typeof raw !== 'object') throw Error('Invalid location policy')
  const { mode, latitude, longitude, radius, maxAccuracy, address } = raw as LocationPolicy
  if (
    !['unrestricted', 'location_required', 'geofence_required'].includes(mode) ||
    !Number.isFinite(maxAccuracy) ||
    maxAccuracy <= 0 ||
    maxAccuracy > 10000
  )
    throw Error('Invalid location policy')
  if (
    address !== undefined &&
    (typeof address !== 'string' ||
      !address.trim() ||
      address.length > 240 ||
      /[\r\n]/.test(address))
  )
    throw Error('Invalid workplace address')
  const base = { mode, maxAccuracy, ...(address ? { address: address.trim() } : {}) }
  if (mode !== 'geofence_required') return base
  if (
    latitude === undefined ||
    longitude === undefined ||
    radius === undefined ||
    !Number.isFinite(latitude) ||
    Math.abs(latitude) > 90 ||
    !Number.isFinite(longitude) ||
    Math.abs(longitude) > 180 ||
    !Number.isFinite(radius) ||
    radius <= 0 ||
    radius > 100000
  )
    throw Error('Invalid geofence')
  return { ...base, latitude, longitude, radius }
}

export function verifyAttendanceLocation(policy: LocationPolicy, raw: unknown, now: number) {
  if (policy.mode === 'unrestricted') return null
  const evidence = locationEvidence(raw, now)
  if (evidence.accuracy > policy.maxAccuracy) throw Error('Location accuracy insufficient')
  if (policy.mode === 'geofence_required') {
    const radians = (value: number) => (value * Math.PI) / 180
    const a =
      Math.sin(radians(evidence.latitude - policy.latitude!) / 2) ** 2 +
      Math.cos(radians(policy.latitude!)) *
        Math.cos(radians(evidence.latitude)) *
        Math.sin(radians(evidence.longitude - policy.longitude!) / 2) ** 2
    const distance = 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, a)))
    if (distance + evidence.accuracy > policy.radius!) throw Error('Outside geofence')
  }
  return evidence
}
