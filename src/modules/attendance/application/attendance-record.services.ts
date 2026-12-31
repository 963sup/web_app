import {
  clockIn,
  clockOut,
  transferAttendance,
  verifyAttendanceLocation,
} from '../domain/attendance-record.aggregates'
import type {
  Attendance,
  LocationEvidence,
  LocationPolicy,
} from '../domain/attendance-record.aggregates'
import type { AttendanceAuthorization, AttendanceStore } from '../ports/attendance-record.ports'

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

export async function recordAttendance({
  store,
  actor,
  org,
  current,
  target,
  now,
  action,
  location,
  locations,
  membership,
}: {
  store: AttendanceStore
  actor: string
  org: string
  current: Attendance | null
  target: { repositoryId: string; abilities: { write: boolean }; archived?: boolean } | null
  now: number
  action: 'clockIn' | 'clockOut' | 'transferAttendance'
  location: unknown
  membership: () => Promise<string | null | undefined>
  locations: {
    policy: (repositoryId: string) => Promise<LocationPolicy>
    record: (
      id: string,
      action: string,
      repositoryId: string,
      at: number,
      policy: LocationPolicy,
      evidence: LocationEvidence | null,
    ) => void
  }
}) {
  const repositoryId =
    action === 'clockOut' ? current?.segments.at(-1)?.repositoryId : target?.repositoryId
  if (!repositoryId) throw Error('Denied')
  const policy = await locations.policy(repositoryId)
  const evidence = verifyAttendanceLocation(policy, location, now)
  const revision = action === 'clockOut' ? null : await membership()
  const operations = attendanceOperations(store, actor, (request) => {
    if (request.accountId !== actor || request.organizationId !== org) return Promise.resolve(false)
    if (request.action === 'clockOut') return Promise.resolve(true)
    return Promise.resolve(
      !!revision &&
        (!current || current.membershipRevision === revision) &&
        !!target &&
        target.repositoryId === request.repositoryId &&
        target.abilities.write &&
        !target.archived,
    )
  })
  if (action === 'clockIn' && !revision) throw Error('Denied')
  const result =
    action === 'clockOut'
      ? await operations.clockOut(now)
      : action === 'clockIn'
        ? await operations.clockIn(
            crypto.randomUUID(),
            org,
            crypto.randomUUID(),
            repositoryId,
            now,
            revision!,
          )
        : await operations.transfer(crypto.randomUUID(), repositoryId, now)
  locations.record(result.id, action, repositoryId, now, policy, evidence)
  return result
}
