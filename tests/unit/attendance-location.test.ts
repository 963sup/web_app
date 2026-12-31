import { expect, test } from 'vitest'
import {
  attendanceOperations,
  recordAttendance,
} from '../../src/modules/attendance/application/attendance-record.services'
import {
  validateLocationPolicy,
  verifyAttendanceLocation,
} from '../../src/modules/attendance/domain/attendance-record.aggregates'
import type { Attendance } from '../../src/modules/attendance/domain/attendance-record.aggregates'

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
  expect(validateLocationPolicy({ ...policy, address: '  測試路 1 號  ' }).address).toBe(
    '測試路 1 號',
  )
  for (const address of [' ', 123, 'a'.repeat(241)])
    expect(() => validateLocationPolicy({ ...policy, address })).toThrow(
      'Invalid workplace address',
    )
  expect(() => validateLocationPolicy({ ...policy, radius: 0 })).toThrow('Invalid geofence')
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

test('attendance rejects duplicate clock-in and preserves membership revision across transfers', async () => {
  let active: Attendance | null = null
  const store = {
    active: () => Promise.resolve(active),
    create: (value: Attendance) => {
      active = value
    },
    save: (value: Attendance) => {
      active = value.clockOutAt === undefined ? value : null
    },
  }
  const ops = attendanceOperations(store, 'acct-1', () => Promise.resolve(true))
  const started = await ops.clockIn('att-1', 'org-1', 'seg-1', 'repo-1', 100, 'rev-1')
  expect(started.membershipRevision).toBe('rev-1')
  await expect(ops.clockIn('att-2', 'org-1', 'seg-2', 'repo-2', 110, 'rev-1')).rejects.toThrow(
    'Already clocked in',
  )
  const transferred = await ops.transfer('seg-3', 'repo-2', 200)
  expect(transferred.membershipRevision).toBe('rev-1')
  expect(transferred.segments[0].endedAt).toBe(200)
  expect(transferred.segments[1].startedAt).toBe(200)
  const finished = await ops.clockOut(300)
  expect(finished.membershipRevision).toBe('rev-1')
  expect(finished.clockOutAt).toBe(300)
})

test('attendance writes evidence only for accepted transitions and allows clock-out after membership loss', async () => {
  let active: Attendance | null = null
  const events: Array<string> = []
  const store = {
    active: () => Promise.resolve(active),
    create: (value: Attendance) => {
      active = value
    },
    save: (value: Attendance) => {
      active = value.clockOutAt === undefined ? value : null
    },
  }
  const deps = {
    actor: 'acct',
    org: 'org',
    store,
    now: 100,
    location: null,
    current: null,
    target: { repositoryId: 'repo', abilities: { write: true } },
    membership: () => Promise.resolve('v1'),
    locations: {
      policy: () =>
        Promise.resolve(validateLocationPolicy({ mode: 'unrestricted', maxAccuracy: 100 })),
      record: (_id: string, action: string, repositoryId: string) => {
        events.push(action + ':' + repositoryId)
      },
    },
  }
  const current = await recordAttendance({ ...deps, action: 'clockIn' })
  const revoked = { ...deps, current, now: 200, membership: () => Promise.resolve(null) }
  await expect(
    recordAttendance({
      ...revoked,
      action: 'transferAttendance',
      target: { ...deps.target, repositoryId: 'other' },
    }),
  ).rejects.toThrow('Denied')
  await recordAttendance({ ...revoked, action: 'clockOut', target: null })
  expect(events).toEqual(['clockIn:repo', 'clockOut:repo'])
})
