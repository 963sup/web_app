import { expect, test } from 'vitest'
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
    const grade = (await workforceOperation(a.token, {
      action: 'createGrade',
      organizationId: org,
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
      workforceOperation(b.token, {
        action: 'decideSalaryBand',
        id: proposal.id,
        status: 'approved',
        reason: 'again',
      }),
    ).rejects.toThrow()
    const compensation = (await workforceOperation(a.token, {
      action: 'proposeCompensation',
      organizationId: org,
      accountId: b.userId,
      jobGradeId: grade.id,
      code: 'L1',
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
