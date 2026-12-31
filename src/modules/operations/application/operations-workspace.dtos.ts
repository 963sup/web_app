import type { Value } from '../../../shared/primitives/schema'
import {
  either,
  flag,
  list,
  nil,
  numeric,
  one,
  optional,
  shape,
  text,
} from '../../../shared/primitives/schema'

export const readLocationPolicy = shape({
  mode: one('unrestricted', 'location_required', 'geofence_required'),
  maxAccuracy: numeric,
  latitude: optional(numeric),
  longitude: optional(numeric),
  radius: optional(numeric),
})
export const readWorkforceView = shape({
  activeLocationPolicy: either(nil, readLocationPolicy),
  settlementRows: list(
    shape({ attendanceId: text, label: text, amount: numeric, canDecide: flag, canPay: flag }),
  ),
  completedAttendances: list(
    shape({ id: text, label: text, clockInAt: numeric, clockOutAt: numeric }),
  ),
  members: list(shape({ id: text, label: text })),
  attendance: either(nil, shape({ organizationId: text, clockInAt: numeric })),
  grades: list(shape({ id: text, code: text, name: text })),
  bands: optional(
    list(shape({ jobGradeId: text, minimum: numeric, midpoint: numeric, maximum: numeric })),
  ),
  salaryRequests: list(
    shape({ id: text, jobGradeId: text, minimum: numeric, midpoint: numeric, maximum: numeric }),
  ),
  compensationRequests: list(
    shape({
      id: text,
      accountId: text,
      label: text,
      jobGradeId: text,
      rate: numeric,
      effectiveFrom: numeric,
    }),
  ),
})

export type LocationPolicy = Value<typeof readLocationPolicy>
export type WorkforceView = Value<typeof readWorkforceView>
