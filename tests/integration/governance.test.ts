import { expect, test } from 'vitest'
import { workspace } from '../../src/interfaces/web/workspace.server'
import { accounts } from '../../src/modules/identity/adapters/identity-account.outbound'
import { organizationHandles } from '../../src/modules/identity/application/identity-directory.services'
import { registry } from '../../src/modules/organization/adapters/organization-organization.outbound'
import { createOrganization } from '../../src/modules/organization/application/organization-govern.commands'
import { current, exchange } from '../../src/interfaces/web/identity.server'
import { changeStatus, manage } from '../../src/interfaces/web/governance.server'
import { salaryBandOperation, workforceOperation } from '../../src/interfaces/web/operations.server'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'

test('transactional membership and account lifecycle', async () => {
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
  const idsToClean = [a.userId, b.userId]
  const org = 'o' + subject.slice(0, 12)
  const run = (token: string, op: string, target = '', id = '') =>
    manage(token, { op, org, target, id, name: 'Test' })
  try {
    const results = await Promise.allSettled([run(a.token, 'create'), run(a.token, 'create')])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    await expect(run(b.token, 'members')).rejects.toThrow()
    const band = {
      organizationId: org,
      jobGradeId: 'missing-grade',
      minimum: 10,
      midpoint: 20,
      maximum: 30,
    }
    await expect(salaryBandOperation(b.token, { ...band, action: 'set' })).rejects.toThrow('Denied')
    await expect(salaryBandOperation(a.token, { ...band, action: 'get' })).resolves.toEqual({
      band: null,
    })
    await expect(salaryBandOperation(a.token, { ...band, action: 'set' })).rejects.toThrow()
    await expect(
      workforceOperation(a.token, {
        action: 'createGrade',
        organizationId: org,
        name: 'old',
        code: 'OLD',
        rank: 1,
      }),
    ).rejects.toThrow()
    const grade = (await workspace(a.token, {
      op: 'positions',
      action: 'createGrade',
      org,
      code: 'L1',
      name: 'L1',
      rank: 1,
    })) as { id: string }
    await expect(
      workforceOperation(a.token, { action: 'view', organizationId: org }),
    ).resolves.toMatchObject({
      attendance: null,
      members: [{ id: a.userId, label: a.userId }],
      salaryRequests: [],
      compensationRequests: [],
      grades: [{ id: grade.id, code: 'L1', name: 'L1' }],
    })
    await expect(
      workforceOperation(b.token, { action: 'view', organizationId: org }),
    ).rejects.toThrow('Denied')
    band.jobGradeId = grade.id
    const proposal = (await workforceOperation(a.token, {
      ...band,
      action: 'proposeSalaryBand',
    })) as { id: string }
    await expect(
      workforceOperation(a.token, {
        action: 'decideSalaryBand',
        id: proposal.id,
        status: 'approved',
        reason: 'ok',
      }),
    ).rejects.toThrow()
    expect(await salaryBandOperation(a.token, { ...band, action: 'get' })).toEqual({ band: null })

    const { id } = (await run(a.token, 'invite', b.userId)) as { id: string }
    expect(await run(b.token, 'inbox')).toHaveLength(1)
    await run(a.token, 'revoke', b.userId, id)
    await expect(run(b.token, 'accept', '', id)).rejects.toThrow()
    const replacement = (await run(a.token, 'invite', b.userId)) as { id: string }
    await expect(run(b.token, 'accept', '', id)).rejects.toThrow()
    await run(b.token, 'decline', '', replacement.id)
    const third = (await run(a.token, 'invite', b.userId)) as { id: string }
    await db
      .collection('invitations')
      .doc(org + '_' + b.userId)
      .update({ expires: Date.now() })
    await expect(run(b.token, 'accept', '', third.id)).rejects.toThrow()
    const final = (await run(a.token, 'invite', b.userId)) as { id: string }
    await expect(run(a.token, 'accept', '', id)).rejects.toThrow()
    await Promise.all([run(b.token, 'accept', '', final.id), run(b.token, 'accept', '', final.id)])
    expect(await run(b.token, 'mine')).toHaveLength(1)
    expect(await run(a.token, 'members')).toHaveLength(2)
    await expect(run(b.token, 'owner', b.userId)).rejects.toThrow()
    await expect(
      workforceOperation(b.token, { action: 'view', organizationId: org }),
    ).resolves.toMatchObject({
      attendance: null,
      grades: [],
      members: [],
      salaryRequests: [],
      compensationRequests: [],
    })
    await run(a.token, 'owner', b.userId)
    await expect(
      workforceOperation(b.token, { action: 'view', organizationId: org }),
    ).resolves.toMatchObject({
      salaryRequests: [
        { id: proposal.id, jobGradeId: grade.id, minimum: 10, midpoint: 20, maximum: 30 },
      ],
    })
    await expect(
      workforceOperation(a.token, { action: 'view', organizationId: org }),
    ).resolves.toMatchObject({ salaryRequests: [] })
    await workforceOperation(b.token, {
      action: 'decideSalaryBand',
      id: proposal.id,
      status: 'approved',
      reason: 'ok',
    })
    expect(await salaryBandOperation(a.token, { ...band, action: 'get' })).toEqual({
      band: { ...band, versionId: proposal.id },
    })
    await expect(
      workspace(a.token, { op: 'positions', action: 'list', org }),
    ).resolves.toMatchObject({
      bands: [{ jobGradeId: grade.id, minimum: 10, midpoint: 20, maximum: 30 }],
    })
    await expect(
      workforceOperation(b.token, {
        action: 'decideSalaryBand',
        id: proposal.id,
        status: 'approved',
        reason: 'again',
      }),
    ).rejects.toThrow()
    const pay = {
      action: 'proposeCompensation',
      organizationId: org,
      accountId: b.userId,
      rate: 20,
      effectiveFrom: Date.now() + 120000,
    }
    await expect(workforceOperation(a.token, pay)).rejects.toThrow()
    const personnel = { op: 'positions', org }
    const { id: familyId } = (await workspace(a.token, {
      ...personnel,
      action: 'createFamily',
      code: 'ENG',
      name: '工程',
    })) as { id: string }
    const position = (action: string, revision: number, extra: Record<string, string> = {}) =>
      workspace(a.token, {
        ...personnel,
        action,
        revision,
        key: crypto.randomUUID(),
        code: 'P1',
        ...extra,
      })
    await position('create', 0, { title: '工程師', team: '', familyId, jobGradeId: grade.id })
    await position('assign', 1, { user: b.userId })
    await expect(workforceOperation(a.token, { ...pay, jobGradeId: grade.id })).rejects.toThrow()
    const compensation = (await workforceOperation(a.token, {
      action: 'proposeCompensation',
      organizationId: org,
      accountId: b.userId,
      rate: 20,
      effectiveFrom: Date.now() + 60000,
    })) as { id: string }
    await expect(
      workforceOperation(b.token, { action: 'view', organizationId: org }),
    ).resolves.toMatchObject({
      compensationRequests: [
        { id: compensation.id, accountId: b.userId, jobGradeId: grade.id, rate: 20 },
      ],
    })
    await workforceOperation(b.token, {
      action: 'decideCompensation',
      id: compensation.id,
      status: 'approved',
      reason: 'ok',
    })

    const propose = async (family: string, activate: boolean) =>
      (
        (await workforceOperation(a.token, {
          ...band,
          action: 'proposeSalaryBand',
          familyId: family,
          activate,
          minimum: 25,
          midpoint: 35,
          maximum: 45,
        })) as { id: string }
      ).id
    const approve = (proposalId: string) =>
      workforceOperation(b.token, {
        action: 'decideSalaryBand',
        id: proposalId,
        status: 'approved',
        reason: 'checked',
      })
    await expect(propose('outside', true)).rejects.toThrow()
    const otherFamily = (await workspace(a.token, {
      ...personnel,
      action: 'createFamily',
      code: 'OPS',
      name: '營運',
    })) as { id: string }
    await expect(approve(await propose(otherFamily.id, true))).rejects.toThrow()
    const previous = (await workforceOperation(a.token, pay)) as { id: string }
    await approve(await propose(familyId, true))
    await expect(
      workforceOperation(b.token, {
        action: 'decideCompensation',
        id: previous.id,
        status: 'approved',
        reason: 'stale',
      }),
    ).rejects.toThrow()
    await expect(workforceOperation(a.token, pay)).rejects.toThrow()
    await expect(
      workforceOperation(a.token, { action: 'view', organizationId: org }),
    ).resolves.toMatchObject({ familyMode: true })
    const pending = (await workforceOperation(a.token, { ...pay, rate: 35 })) as { id: string }
    await position('end', 2, { reason: '異動' })
    await position('assign', 3, { user: b.userId })
    await expect(
      workforceOperation(b.token, {
        action: 'decideCompensation',
        id: pending.id,
        status: 'approved',
        reason: 'stale',
      }),
    ).rejects.toThrow()
    const currentPay = (await workforceOperation(a.token, { ...pay, rate: 35 })) as { id: string }
    await workforceOperation(b.token, {
      action: 'decideCompensation',
      id: currentPay.id,
      status: 'approved',
      reason: 'ok',
    })
    await expect(workspace(a.token, { ...personnel, action: 'list' })).resolves.toMatchObject({
      bands: [{ familyId, minimum: 25 }],
    })
    const history = db.collection('operationsCompensations').doc(compensation.id)
    const snapshot = (await history.get()).data()
    expect(snapshot).toMatchObject({
      jobGradeId: grade.id,
      rate: 20,
      band: { versionId: proposal.id },
      basis: { familyId, position: 'P1' },
    })
    await expect(
      salaryBandOperation(a.token, { ...band, action: 'get', familyId: otherFamily.id }),
    ).resolves.toEqual({ band: null })
    await approve(await propose(otherFamily.id, false))
    await expect(
      salaryBandOperation(a.token, { ...band, action: 'get', familyId }),
    ).resolves.toMatchObject({ band: { familyId, minimum: 25 } })
    const back = (await workforceOperation(a.token, {
      ...band,
      action: 'proposeSalaryBand',
      activate: true,
    })) as { id: string }
    await approve(back.id)
    await expect(
      workforceOperation(a.token, { action: 'view', organizationId: org }),
    ).resolves.toMatchObject({ familyMode: false })
    expect((await history.get()).data()).toEqual(snapshot)
    const race = await Promise.allSettled([
      run(a.token, 'member', a.userId),
      run(b.token, 'member', b.userId),
    ])
    expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    const [owner, member] = race[0].status === 'fulfilled' ? [b, a] : [a, b]
    expect(race.find((r) => r.status === 'rejected')?.reason).toMatchObject({ message: 'Denied' })
    const members = await run(owner.token, 'members')
    expect(members).toHaveLength(2)
    expect(members).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ userId: owner.userId, role: 'owner' }),
        expect.objectContaining({ userId: member.userId, role: 'member' }),
      ]),
    )
    await expect(changeStatus(owner.userId, 'suspended')).rejects.toThrow('Last active owner')
    expect(await current(owner.token)).toMatchObject({ userId: owner.userId })
    // The session lifecycle below always exercises A as a non-owner.
    if (owner === a) {
      await run(a.token, 'owner', b.userId)
      await run(a.token, 'member', a.userId)
    }
    const methods = (await run(a.token, 'methods')) as Array<{ id: string }>
    await expect(run(a.token, 'unlink', '', methods[0].id)).rejects.toThrow()
    const extra = await exchange('login', proof(), null)
    const devices = (await run(a.token, 'sessions')) as Array<{ id: string; current: boolean }>
    const key = devices.find((d) => !d.current)!.id
    await expect(run(b.token, 'end', '', key)).rejects.toThrow()
    await run(a.token, 'end', '', key)
    expect(await current(extra.token)).toBeNull()
    const other = await exchange('login', proof(), null)
    await run(a.token, 'logoutAll')
    expect(await current(other.token)).toBeNull()
    const fresh = await exchange('login', proof(), null)
    await changeStatus(a.userId, 'suspended')
    await expect(run(fresh.token, 'members')).rejects.toThrow()
    await changeStatus(a.userId, 'active')
    expect(await current(fresh.token)).toBeNull()
    const linked = await exchange('bind', { ...proof(), provider: 'line' }, b.token)
    const list = (await run(linked.token, 'methods')) as Array<{ id: string; provider: string }>
    await run(linked.token, 'unlink', '', list.find((m) => m.provider === 'line')!.id)
    expect(await current(linked.token)).toBeNull()
    const separate = await exchange('login', { ...proof(), provider: 'line' }, null)
    expect(separate.userId).not.toBe(b.userId)
    expect(separate.userId).not.toBe(a.userId)
    idsToClean.push(separate.userId)
  } finally {
    for (const userId of idsToClean) {
      for (const col of ['sessions', 'identities', 'proofs', 'memberships']) {
        const docs = await db.collection(col).where('userId', '==', userId).get()
        await Promise.all(docs.docs.map((d) => d.ref.delete()))
      }
      await db.collection('accounts').doc(userId).delete()
    }
    for (const d of (await db.collection('invitations').where('org', '==', org).get()).docs)
      await d.ref.delete()
    await db
      .collection('operationsSalaryBands')
      .doc(org + ':L1')
      .delete()
    await db.collection('organizations').doc(org).delete()
    await db.collection('handles').doc(org).delete()
  }
}, 60000)

test('canonical user and organization claims compete; aborted creation leaves all three documents absent', async () => {
  expect(process.env.FIRESTORE_EMULATOR_HOST).toBe('127.0.0.1:18080')
  expect(process.env.WEB_APP_FIREBASE_PROJECT).toBe('demo-web-app')
  const db = connectFirebase('demo-web-app').firestore
  const slug = 'race' + crypto.randomUUID().replaceAll('-', '')
  const { token, userId } = await exchange(
    'register',
    {
      provider: 'firebase',
      issuer: 'demo',
      subject: crypto.randomUUID(),
      proof: crypto.randomUUID(),
    },
    null,
  )
  const key = db.collection('handles').doc(slug)
  const org = db.collection('organizations').doc(slug)
  const member = db.collection('memberships').doc(slug + '_' + userId)
  const account = db.collection('accounts').doc(userId)
  try {
    await expect(
      db.runTransaction(async (tx) => {
        await createOrganization(registry(db, tx), organizationHandles(accounts(db, tx)), userId, {
          org: slug,
          name: 'Race',
        })
        throw Error('abort after staging')
      }),
    ).rejects.toThrow('abort after staging')
    for (const snapshot of await db.getAll(key, org, member)) expect(snapshot.exists).toBe(false)
    const results = await Promise.allSettled([
      manage(token, { op: 'create', org: slug.toUpperCase(), name: 'Race' }),
      workspace(token, { op: 'claimHandle', handle: '@' + slug }),
    ])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    const organizationWon = results[0].status === 'fulfilled'
    expect((await key.get()).data()).toEqual(
      organizationWon
        ? { kind: 'organization', targetId: slug }
        : { kind: 'user', targetId: userId },
    )
    expect((await org.get()).exists).toBe(organizationWon)
    expect((await member.get()).get('role')).toBe(organizationWon ? 'owner' : undefined)
    expect((await account.get()).get('handle')).toBe(organizationWon ? undefined : slug)
    if (organizationWon)
      await expect(workspace(token, { op: 'claimHandle', handle: slug })).rejects.toThrow(
        'Handle already taken',
      )
    else
      await expect(manage(token, { op: 'create', org: slug, name: 'Race' })).rejects.toThrow(
        'Already exists',
      )
  } finally {
    await Promise.all([key, org, member, account].map((ref) => ref.delete()))
    for (const name of ['sessions', 'identities', 'proofs']) {
      const rows = await db.collection(name).where('userId', '==', userId).get()
      await Promise.all(rows.docs.map((row) => row.ref.delete()))
    }
  }
}, 30000)
