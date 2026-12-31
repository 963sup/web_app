import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import {
  clockIn,
  clockOut,
  transferAttendance,
  validateLocationPolicy,
  verifyAttendanceLocation,
} from '../domain/attendance-record.aggregates'
import type {
  Attendance,
  LocationEvidence,
  LocationPolicy,
} from '../domain/attendance-record.aggregates'
import type { AttendanceStore } from '../ports/attendance-record.ports'
import type { AttendanceSettlementSource } from '../ports/attendance-settlement-source.ports'

export function attendances(db: Database, tx: Transaction): AttendanceStore {
  const records = db.collection('operationsAttendances')
  const active = db.collection('operationsActiveAttendances')
  function key(id: string) {
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw Error('Invalid attendance key')
    return id
  }
  function restore(row: unknown, id: string, accountId: string): Attendance {
    if (!row || typeof row !== 'object') throw Error('Invalid attendance snapshot')
    const data = row as Attendance
    if (
      data.id !== id ||
      data.accountId !== accountId ||
      data.clockOutAt !== undefined ||
      !Array.isArray(data.segments) ||
      !data.segments.length
    )
      throw Error('Invalid attendance snapshot')
    const first = data.segments[0]
    let result = clockIn(
      id,
      data.organizationId,
      accountId,
      first.id,
      first.repositoryId,
      data.clockInAt,
      data.membershipRevision,
    )
    for (const segment of data.segments.slice(1)) {
      result = transferAttendance(result, segment.id, segment.repositoryId, segment.startedAt)
    }
    if (
      result.segments.some((segment, i) => {
        const stored = data.segments[i]
        return segment.startedAt !== stored.startedAt || segment.endedAt !== stored.endedAt
      })
    )
      throw Error('Invalid attendance segments')
    return result
  }
  return {
    async active(accountId) {
      const pointer = (await tx.get(active.doc(key(accountId)))).data()
      if (!pointer) return null
      if (typeof pointer.id !== 'string') throw Error('Invalid attendance pointer')
      const row = (await tx.get(records.doc(key(pointer.id)))).data()
      return restore(row, pointer.id, accountId)
    },
    create(attendance) {
      tx.create(records.doc(key(attendance.id)), attendance)
      tx.create(active.doc(key(attendance.accountId)), { id: attendance.id })
    },
    save(attendance) {
      tx.set(records.doc(key(attendance.id)), attendance)
      if (attendance.clockOutAt !== undefined) tx.delete(active.doc(key(attendance.accountId)))
    },
  }
}

export function attendanceLocations(db: Database, tx: Transaction) {
  const policies = db.collection('operationsAttendanceLocationPolicies')
  const evidence = db.collection('operationsAttendanceLocationEvidence')
  return {
    async policy(repositoryId: string) {
      const row = (await tx.get(policies.doc(repositoryId))).data()
      return row
        ? validateLocationPolicy(row)
        : validateLocationPolicy({ mode: 'unrestricted', maxAccuracy: 100 })
    },
    configure(repositoryId: string, raw: unknown) {
      const policy = validateLocationPolicy(raw)
      tx.set(policies.doc(repositoryId), policy)
      return policy
    },
    record(
      attendanceId: string,
      action: string,
      repositoryId: string,
      at: number,
      policy: LocationPolicy,
      location: LocationEvidence | null,
    ) {
      tx.create(evidence.doc(crypto.randomUUID()), {
        attendanceId,
        action,
        repositoryId,
        at,
        policy,
        location,
      })
    },
    verify: verifyAttendanceLocation,
  }
}

async function completedAttendance(db: Database, tx: Transaction, id: string) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw Error('Invalid attendance key')
  const row = (await tx.get(db.collection('operationsAttendances').doc(id))).data()
  return row ? restoreCompleted(id, row as Attendance) : null
}

export function attendanceSettlementSource(
  db: Database,
  tx: Transaction,
): AttendanceSettlementSource {
  return {
    async completed(attendanceId) {
      const value = await completedAttendance(db, tx, attendanceId)
      if (!value || value.clockOutAt === undefined) return null
      return {
        id: value.id,
        organizationId: value.organizationId,
        accountId: value.accountId,
        membershipRevision: value.membershipRevision,
        clockInAt: value.clockInAt,
        clockOutAt: value.clockOutAt,
      }
    },
  }
}

function restoreCompleted(id: string, row: Attendance) {
  if (row.id !== id || !row.segments.length || row.clockOutAt === undefined)
    throw Error('Invalid completed attendance')
  const first = row.segments[0]
  let value = clockIn(
    id,
    row.organizationId,
    row.accountId,
    first.id,
    first.repositoryId,
    row.clockInAt,
    row.membershipRevision,
  )
  for (const segment of row.segments.slice(1))
    value = transferAttendance(value, segment.id, segment.repositoryId, segment.startedAt)
  value = clockOut(value, row.clockOutAt)
  if (
    value.segments.some(
      (segment, i) =>
        segment.startedAt !== row.segments[i].startedAt ||
        segment.endedAt !== row.segments[i].endedAt,
    )
  )
    throw Error('Invalid attendance segments')
  return value
}
export async function completedAttendanceChoices(db: Database, tx: Transaction, org: string) {
  const rows = await tx.get(
    db.collection('operationsAttendances').where('organizationId', '==', org),
  )
  const values = rows.docs
    .filter((doc) => typeof doc.data().clockOutAt === 'number')
    .map((doc) => restoreCompleted(doc.id, doc.data() as Attendance))
  return values.flatMap((value) =>
    value.clockOutAt !== undefined
      ? [
          {
            id: value.id,
            accountId: value.accountId,
            clockInAt: value.clockInAt,
            clockOutAt: value.clockOutAt,
          },
        ]
      : [],
  )
}
