import { workforceOperation } from '../../src/interfaces/web/operations.server'
import { expect, test } from 'vitest'
import { exchange } from '../../src/interfaces/web/identity.server'

import { manage } from '../../src/interfaces/web/governance.server'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'

test('time isolation, overlap races, independent approval and settlement', async () => {
  expect(process.env.WEB_APP_ENV).toBe('local')
  expect(process.env.WEB_APP_FIREBASE_PROJECT).toBe('demo-web-app')
  expect(process.env.FIRESTORE_EMULATOR_HOST).toBe('127.0.0.1:18080')
  const db = connectFirebase('demo-web-app').firestore
  const subject = crypto.randomUUID()
  const proof = (id = subject) => ({
    provider: 'firebase' as const,
    issuer: 'demo',
    subject: id,
    proof: crypto.randomUUID(),
  })
  const a = await exchange('register', proof(), null)
  const b = await exchange('register', proof(crypto.randomUUID()), null)
  const org = 'o' + subject.slice(0, 12)
  const other = org + 'x'

  const run = (token: string, action: string, body: object = {}, organizationId = org) =>
    workforceOperation(token, { action, organizationId, ...body })
  const rate = db.collection('operationsCompensations').doc()
  const ledger = db.collection('operationsSettlements')
  let paid = ''
  const attendance = db.collection('operationsAttendances').doc()
  let worked = ''
  try {
    for (const name of [org, other]) await manage(a.token, { op: 'create', org: name, name: 'A' })
    const join = async () => {
      const { id } = (await manage(a.token, { op: 'invite', org, target: b.userId })) as {
        id: string
      }
      await manage(b.token, { op: 'accept', org, id })
    }
    await join()
    const plan = {
      accountId: b.userId,
      team: 'eng',
      startAt: Date.now() + 3600000,
      endAt: Date.now() + 7200000,
    }
    await manage(a.token, { op: 'team', org, action: 'create', team: 'eng' })
    await expect(run(a.token, 'planShift', plan)).rejects.toThrow()
    await manage(a.token, { op: 'team', org, action: 'add', team: 'eng', target: b.userId })
    await expect(run(b.token, 'planShift', plan)).rejects.toThrow()
    const shift = (await run(a.token, 'planShift', plan)) as { id: string }
    await expect(run(a.token, 'planShift', plan)).rejects.toThrow()
    await expect(run(a.token, 'cancelShift', shift, other)).rejects.toThrow()
    await expect(run(b.token, 'timeView', { section: 'scheduling' })).resolves.toMatchObject({
      members: [],
      rows: [{ detail: 'eng', canCancel: false }],
    })
    await run(a.token, 'cancelShift', shift)
    for (const section of ['scheduling', 'leave', 'timesheet'])
      await expect(run(b.token, 'timeView', { section }, other)).rejects.toThrow()
    const p = { startAt: 10000, endAt: 3610000 }
    const request = { ...p, category: '特休', paid: true }
    const absence = (await run(b.token, 'requestLeave', request)) as { id: string }
    const decide = { ...absence, status: 'approved', reason: 'ok' }
    await expect(run(b.token, 'decideLeave', decide)).rejects.toThrow()
    await expect(run(a.token, 'decideLeave', decide, other)).rejects.toThrow()
    const input = { ...p, leaveId: absence.id, note: '' }
    await expect(run(b.token, 'submitTime', input)).rejects.toThrow()
    await run(a.token, 'decideLeave', decide)
    const read = async () =>
      (await run(b.token, 'timeView', { section: 'timesheet' })) as {
        rows: Array<{ id: string; status: string }>
      }
    const {
      rows: [sheet],
    } = await read()
    expect(sheet).toMatchObject({ status: 'approved', detail: '有薪假', canDecide: false })
    paid = sheet.id
    const proposal = { timesheetId: sheet.id }
    await expect(run(a.token, 'decideTime', { ...decide, id: sheet.id })).rejects.toThrow()
    await expect(run(a.token, 'proposeSettlement', proposal, other)).rejects.toThrow()
    await expect(run(b.token, 'proposeSettlement', proposal)).rejects.toThrow()
    await expect(run(b.token, 'payrollView')).rejects.toThrow()
    await expect(run(a.token, 'payrollView', {}, other)).resolves.toMatchObject({
      approvedTimesheets: [],
    })
    await expect(run(a.token, 'payrollView')).resolves.toMatchObject({
      approvedTimesheets: [{ id: sheet.id }],
    })
    await expect(run(a.token, 'proposeSettlement', { attendanceId: sheet.id })).rejects.toThrow()
    const membership = await db
      .collection('memberships')
      .doc(org + '_' + b.userId)
      .get()
    await rate.create({
      id: rate.id,
      organizationId: org,
      accountId: b.userId,
      membershipRevision: membership.get('revision'),
      assignmentId: 'job',
      policyId: 'policy',
      jobCode: 'ENG11',
      ended: false,
      effectiveFrom: 1,
      rate: 250,
    })
    const root = db.collection('organizations').doc(org)
    expect((await root.collection('timeExceptions').get()).empty).toBe(true)
    const id = crypto.randomUUID()
    await root
      .collection('plannedShifts')
      .doc(id)
      .create({
        id,
        organizationId: org,
        accountId: b.userId,
        membershipRevision: membership.get('revision'),
        team: 'eng',
        teamKey: 'eng@fixture',
        startAt: p.endAt,
        endAt: p.endAt + 3600000,
        createdBy: a.userId,
        cancelled: false,
      })
    const normal = {
      organizationId: org,
      accountId: b.userId,
      membershipRevision: membership.get('revision'),
    }
    const startAt = p.endAt + 3600000,
      endAt = startAt + 3600000
    const planned = root.collection('plannedShifts').doc()
    await planned.create({
      ...normal,
      id: planned.id,
      team: 'eng',
      teamKey: 'eng@fixture',
      startAt,
      endAt,
      createdBy: a.userId,
      cancelled: false,
    })
    const split = startAt + 1250000
    await attendance.create({
      ...normal,
      id: attendance.id,
      clockInAt: startAt,
      clockOutAt: endAt,
      segments: [
        { id: 'one', repositoryId: 'r1', startedAt: startAt, endedAt: split },
        { id: 'two', repositoryId: 'r2', startedAt: split, endedAt: endAt },
      ],
    })
    const { rows } = await read()
    const missing = rows[1]
    expect(rows[2]).toMatchObject({ status: 'approved', canDecide: false, canCorrect: false })
    worked = rows[2].id
    expect((await root.collection('timeExceptions').get()).empty).toBe(true)
    await expect(
      run(a.token, 'proposeSettlement', { timesheetId: worked }, other),
    ).rejects.toThrow()
    await expect(run(a.token, 'proposeSettlement', { timesheetId: worked })).resolves.toMatchObject(
      { amount: 250, durationMs: 3600000, startAt, endAt },
    )
    await expect(run(b.token, 'requestLeave', { ...request, startAt, endAt })).rejects.toThrow()

    expect(missing).toMatchObject({ status: 'missing', canCorrect: true })
    const correction = { id: missing.id, reason: '忘記打卡' }
    await expect(run(a.token, 'requestCorrection', correction)).rejects.toThrow()
    await expect(run(b.token, 'requestCorrection', { ...correction, ...p })).rejects.toThrow()
    const requests = await Promise.allSettled(
      [1, 2].map(() => run(b.token, 'requestCorrection', correction)),
    )
    expect(requests.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    const approval = { ...decide, id: missing.id }
    await expect(run(b.token, 'decideTime', approval)).rejects.toThrow()
    await expect(run(a.token, 'decideTime', approval, other)).rejects.toThrow()
    await expect(run(a.token, 'proposeSettlement', { timesheetId: missing.id })).rejects.toThrow()
    await run(a.token, 'decideTime', { ...approval, status: 'rejected' })
    await expect(run(a.token, 'decideTime', approval)).rejects.toThrow()
    await expect(run(a.token, 'proposeSettlement', { timesheetId: missing.id })).rejects.toThrow()
    await manage(a.token, { op: 'remove', org, target: b.userId })
    await expect(read()).rejects.toThrow()
    await join()
    expect((await read()).rows).toEqual([])
    const race = await Promise.allSettled(
      [1, 2].map(() => run(a.token, 'proposeSettlement', proposal)),
    )
    expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect((await ledger.doc(paid).get()).data()).toMatchObject({
      ...p,
      amount: 250,
      membershipRevision: membership.get('revision'),
    })
    await expect(run(a.token, 'payrollView')).resolves.toMatchObject({
      approvedTimesheets: [],
      settlementRows: expect.arrayContaining([
        expect.objectContaining({ timesheetId: sheet.id, amount: 250 }),
        expect.objectContaining({ timesheetId: worked, amount: 250 }),
      ]),
    })
  } finally {
    if (paid) await ledger.doc(paid).delete()
    if (worked) await ledger.doc(worked).delete()
    await attendance.delete()
    await rate.delete()
    for (const userId of [a.userId, b.userId]) {
      for (const col of ['sessions', 'identities', 'proofs', 'memberships']) {
        const docs = await db.collection(col).where('userId', '==', userId).get()
        await Promise.all(docs.docs.map((d) => d.ref.delete()))
      }
      await db.collection('accounts').doc(userId).delete()
    }
    for (const d of (await db.collection('invitations').where('org', '==', org).get()).docs)
      await d.ref.delete()

    await db.recursiveDelete(db.collection('organizations').doc(org))
    await db.recursiveDelete(db.collection('organizations').doc(other))
  }
}, 60000)
