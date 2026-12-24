import { expect, test } from 'vitest'
import {
  validateLocationPolicy,
  verifyAttendanceLocation,
} from '../../src/modules/operations/domain/operations-attendance.aggregates'

test('attendance location policies validate freshness, accuracy and geofence', () => {
  const now = 100000
  const evidence = { latitude: 24, longitude: 120, accuracy: 10, capturedAt: now }
  const policy = validateLocationPolicy({
    mode: 'geofence_required',
    latitude: 24,
    longitude: 120,
    radius: 100,
    maxAccuracy: 50,
  })
  expect(verifyAttendanceLocation(policy, evidence, now)).toEqual(evidence)
  expect(() => verifyAttendanceLocation(policy, { ...evidence, latitude: 25 }, now)).toThrow(
    'Outside geofence',
  )
  expect(() => verifyAttendanceLocation(policy, { ...evidence, accuracy: 51 }, now)).toThrow(
    'accuracy',
  )
  expect(() => verifyAttendanceLocation(policy, { ...evidence, capturedAt: 1 }, now)).toThrow(
    'Invalid location',
  )
  expect(() => verifyAttendanceLocation(policy, null, now)).toThrow('Location required')
  expect(
    verifyAttendanceLocation(
      validateLocationPolicy({ mode: 'unrestricted', maxAccuracy: 100 }),
      null,
      now,
    ),
  ).toBeNull()
})
