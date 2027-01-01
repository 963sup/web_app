import { emulator, register } from './fixtures'
import { workspace } from '../../src/interfaces/web/workspace.server'
import type { GrantView } from '../../src/modules/authorization/application/authorization-business.dtos'
import { workforceOperation } from '../../src/interfaces/web/operations.server'
import { expect, test } from 'vitest'

import { manage } from '../../src/interfaces/web/governance.server'

test('delegation scopes, approval pools, live revocation and rejoining', async () => {
  const db = emulator()
  const subject = crypto.randomUUID()
  const a = await register(subject)
  const b = await register()
  const org = 'o' + subject.slice(0, 12)
  const other = org + 'x'

  const run = (token: string, action: string, body: object = {}, organizationId = org) =>
    workforceOperation(token, { action, organizationId, ...body })

  const c = await register()
  const join = async (user: typeof b) => {
    const { id } = (await manage(a.token, { op: 'invite', org, target: user.userId })) as {
      id: string
    }
    await manage(user.token, { op: 'accept', org, id })
  }
  const team = (action: string, name: string, user = b, token = a.token) =>
    manage(token, { op: 'team', org, action, team: name, target: user.userId })
  const grants = () => run(a.token, 'grantView') as Promise<GrantView>
  const change = async (grant: object, operation = 'grant', token = a.token, scope = org) =>
    run(token, 'changeGrant', { grant, operation, revision: (await grants()).revision }, scope)
  const upcoming = Date.now() + 86400000
  const shift = (slug: string, startAt: number) => ({
    accountId: b.userId,
    team: slug,
    startAt,
    endAt: startAt + 3600000,
  })
  const jobId = crypto.randomUUID()
  const job = db.collection('workforceAssignments').doc(org + ':' + jobId)
  const presence = db.collection('operationsAttendances').doc()
  const calendar = (token: string, section = 'leave') => run(token, 'timeView', { section })
  try {
    for (const name of [org, other]) await manage(a.token, { op: 'create', org: name, name: 'A' })
    await join(b)
    await join(c)
    for (const name of ['eng', 'hse', 'hr']) await team('create', name)
    await team('add', 'eng')
    await team('add', 'hse')
    await team('add', 'hr', c)
    const { users, teams } = await grants()
    const key = (name: string) => teams.find((t) => t.label === name)!.key
    const direct = {
      kind: 'user',
      subject: users.find((u) => u.key.startsWith(c.userId + '@'))!.key,
      permission: 'leave.approve',
      scope: key('eng'),
    }
    const hr = { ...direct, kind: 'team', subject: key('hr') }
    await expect(run(c.token, 'grantView')).rejects.toThrow('Denied')
    await expect(change(direct, 'grant', c.token)).rejects.toThrow('Denied')
    await expect(change(direct, 'grant', a.token, other)).rejects.toThrow()
    await expect(change({ ...hr, permission: 'finance.pay' })).rejects.toThrow()
    await change(hr)
    await expect(
      run(a.token, 'changeGrant', { operation: 'revoke', revision: 0, grant: hr }),
    ).rejects.toThrow('Stale grants')
    await change({ ...hr, permission: 'scheduling.manage' })
    await run(c.token, 'planShift', shift('eng', upcoming))
    await expect(run(b.token, 'workday')).resolves.toEqual({
      clockInAt: null,
      elsewhere: false,
      missing: 0,
      shift: { team: 'eng', startAt: upcoming, endAt: upcoming + 3600000, away: false },
    })
    await expect(run(a.token, 'workday')).resolves.toMatchObject({ shift: null, missing: 0 })
    await expect(run(c.token, 'workday', { accountId: b.userId })).rejects.toThrow()
    await expect(run(b.token, 'workday', {}, other)).rejects.toThrow()
    await expect(run(c.token, 'planShift', shift('hse', upcoming + 3600000))).rejects.toThrow()
    await run(a.token, 'planShift', shift('hse', upcoming + 3600000))
    const leave = async (startAt: number, endAt: number) =>
      (await run(b.token, 'requestLeave', { category: '休假', paid: false, startAt, endAt })) as {
        id: string
      }
    const one = await leave(upcoming, upcoming + 10000)
    const both = await leave(upcoming + 30000, upcoming + 4000000)
    const none = await leave(upcoming + 8000000, upcoming + 9000000)
    const approve = (id: string, token = c.token) =>
      run(token, 'decideLeave', { id, status: 'approved', reason: 'ok' })
    await expect(calendar(c.token)).resolves.toMatchObject({
      rows: [{ id: one.id, canDecide: true }],
    })
    await expect(approve(both.id)).rejects.toThrow()
    await expect(approve(none.id)).rejects.toThrow()
    const queue = () => workspace(c.token, { op: 'notification', action: 'list', view: 'unread' })
    await expect(queue()).resolves.toMatchObject({
      approvals: [{ org, section: 'leave', count: 1 }],
    })
    await expect(workspace(c.token, { op: 'home' })).resolves.toMatchObject({
      approvals: [{ org, section: 'leave', count: 1 }],
    })
    await expect(workspace(c.token, { op: 'approvalQueue' })).resolves.toMatchObject({
      approvals: [{ org, section: 'leave', count: 1 }],
    })
    await team('promote', 'hr', c)
    await expect(team('add', 'hr', b, c.token)).rejects.toThrow()
    await team('drop', 'hr', c)
    await expect(approve(one.id)).rejects.toThrow()
    await expect(queue()).resolves.toMatchObject({ approvals: [] })
    await expect(workspace(c.token, { op: 'approvalQueue' })).resolves.toMatchObject({
      approvals: [],
    })
    await team('delete', 'hr')
    await team('create', 'hr')
    await team('add', 'hr', c)
    await expect(approve(one.id)).rejects.toThrow()
    await team('drop', 'hr', c)
    await team('add', 'eng', c)
    const maintain = { ...direct, subject: key('eng'), kind: 'maintainer' }
    await change(maintain)
    await expect(approve(one.id)).rejects.toThrow()
    await team('promote', 'eng', c)
    await expect(queue()).resolves.toMatchObject({
      approvals: [{ org, section: 'leave', count: 1 }],
    })
    await team('demote', 'eng', c)
    await expect(approve(one.id)).rejects.toThrow()
    await team('drop', 'eng', c)
    await change(direct)
    await change(direct, 'revoke')
    await expect(approve(one.id)).rejects.toThrow()
    await change(direct)
    const race = await Promise.allSettled([approve(one.id), approve(one.id, a.token)])
    expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    const revision = (
      await db
        .collection('memberships')
        .doc(org + '_' + b.userId)
        .get()
    ).get('revision')
    await job.create({
      id: jobId,
      user: b.userId,
      org,
      team: 'eng',
      membership: revision,
      start: 1,
      end: 0,
      revision: 1,
      assignedBy: a.userId,
      endedBy: '',
      reason: 'primary',
      title: 'Engineer',
      familyName: 'Engineering',
      jobCode: 'ENG11',
    })
    const primary = await leave(upcoming + 12000000, upcoming + 13000000)
    await approve(primary.id)
    await expect(approve(none.id)).rejects.toThrow()
    await presence.create({
      id: presence.id,
      organizationId: org,
      accountId: b.userId,
      membershipRevision: revision,
      clockInAt: 5000,
      clockOutAt: 55000,
      segments: [{ id: 'one', repositoryId: 'r1', startedAt: 5000, endedAt: 55000 }],
    })
    await expect(calendar(c.token, 'timesheet')).resolves.toMatchObject({ rows: [] })
    const timeGrant = { ...direct, permission: 'timesheet.approve' }
    await change(timeGrant)
    const sheet = (await calendar(c.token, 'timesheet')) as {
      rows: Array<{ id: string; canDecide: boolean }>
    }
    expect(sheet.rows[0].canDecide).toBe(true)
    const decision = { id: sheet.rows[0].id, status: 'approved', reason: 'ok' }
    await change(timeGrant, 'revoke')
    await expect(run(c.token, 'decideTime', decision)).rejects.toThrow()
    await change(timeGrant)
    await run(c.token, 'decideTime', decision)
    await expect(run(a.token, 'decideTime', decision)).rejects.toThrow()
    await change({ ...direct, scope: key('hse') })
    await approve(both.id)
    await expect(approve(none.id)).rejects.toThrow()
    await change({ ...direct, scope: '' })
    await change({ ...direct, permission: 'payroll.approve', scope: '' })
    await expect(run(c.token, 'payrollView')).resolves.toMatchObject({ approvedTimesheets: [] })
    await expect(run(c.token, 'proposeSettlement', { timesheetId: 'bogus' })).rejects.toThrow(
      'Denied',
    )
    await manage(a.token, { op: 'remove', org, target: c.userId })
    await expect(approve(none.id)).rejects.toThrow()
    await expect(run(c.token, 'workday')).rejects.toThrow()
    await join(c)
    await expect(approve(none.id)).rejects.toThrow()
    await expect(run(c.token, 'payrollView')).rejects.toThrow()
  } finally {
    await job.delete()
    await presence.delete()
    for (const userId of [a.userId, b.userId, c.userId]) {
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
