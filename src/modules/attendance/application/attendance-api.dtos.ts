import type { Value } from '../../../shared/primitives/schema'
import { endpoint, numeric, one, optional, shape, text } from '../../../shared/primitives/schema'

const org = { organizationId: text }
const repository = { ...org, repositoryName: text }
const location = optional(
  shape({ latitude: numeric, longitude: numeric, accuracy: numeric, capturedAt: numeric }, true),
)
const change = shape({ id: text })

export const readLocationPolicy = shape({
  mode: one('unrestricted', 'location_required', 'geofence_required'),
  maxAccuracy: numeric,
  address: optional(text),
  latitude: optional(numeric),
  longitude: optional(numeric),
  radius: optional(numeric),
})

export const attendanceEndpoints = {
  resolveWorkplace: endpoint(
    { ...repository, address: text },
    shape({ latitude: numeric, longitude: numeric, formattedAddress: text }),
  ),
  locationPolicy: endpoint(repository, readLocationPolicy),
  configureLocationPolicy: endpoint(
    { ...repository, policy: readLocationPolicy },
    readLocationPolicy,
  ),
  clockIn: endpoint({ ...repository, location }, change),
  transferAttendance: endpoint({ ...repository, location }, change),
  clockOut: endpoint({ ...org, location }, change),
}

export type LocationPolicyDto = Value<typeof readLocationPolicy>
export type AttendanceViewProjection = Readonly<{
  activeLocationPolicy: LocationPolicyDto | null
  attendance: Readonly<{ organizationId: string; clockInAt: number }> | null
}>
