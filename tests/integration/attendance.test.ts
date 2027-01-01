import { expect, test } from 'vitest'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'
import { attendances } from '../../src/modules/attendance/adapters/attendance-record.outbound'
import { attendanceOperations } from '../../src/modules/attendance/application/attendance-record.services'

test('one active attendance per account across organizations, atomic segments and denial', async () => {
  expect(process.env.WEB_APP_ENV).toBe('local')
  expect(process.env.FIRESTORE_EMULATOR_HOST).toMatch(/^(localhost|127[.]0[.]0[.]1):18080$/)
  const db = connectFirebase('demo-web-app').firestore
  const account = crypto.randomUUID()
  const ids = [crypto.randomUUID(), crypto.randomUUID()]
  const run = <T>(fn: (ops: ReturnType<typeof attendanceOperations>) => Promise<T>, allow = true) =>
    db.runTransaction((tx) =>
      fn(attendanceOperations(attendances(db, tx), account, () => Promise.resolve(allow))),
    )
  try {
    await expect(
      run((ops) => ops.clockIn(ids[0], 'org-a', 's1', 'repo-a', 1, 'm1'), false),
    ).rejects.toThrow('Denied')
    const race = await Promise.allSettled(
      ids.map((id, i) => run((ops) => ops.clockIn(id, 'org-' + i, 's1', 'repo-a', 1, 'm1'))),
    )
    expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    await expect(run((ops) => ops.transfer('s2', 'repo-b', 2), false)).rejects.toThrow('Denied')
    const next = await run((ops) => ops.transfer('s2', 'repo-b', 2))
    expect(next.segments[0].endedAt).toBe(2)
    expect(next.segments[1].startedAt).toBe(2)
    const closed = await run((ops) => ops.clockOut(3))
    expect(closed.clockOutAt).toBe(3)
    expect(closed.segments[1].endedAt).toBe(3)
    await expect(run((ops) => ops.clockOut(4))).rejects.toThrow('No active attendance')
    expect((await db.collection('operationsActiveAttendances').doc(account).get()).exists).toBe(
      false,
    )
  } finally {
    await db.collection('operationsActiveAttendances').doc(account).delete()
    await Promise.all(ids.map((id) => db.collection('operationsAttendances').doc(id).delete()))
  }
}, 60000)
