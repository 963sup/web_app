import { membershipStore } from '../../src/modules/membership/server'
import { teamDirectory } from '../../src/modules/team/server'
import { expect, test } from 'vitest'
import { workspace } from '../../src/interfaces/web/workspace.server'
import { accounts } from '../../src/modules/identity/adapters/identity-account.outbound'
import { organizationHandles } from '../../src/modules/identity/application/identity-directory.services'
import { registry } from '../../src/modules/organization/adapters/organization-organization.outbound'
import { createOrganization } from '../../src/modules/organization/application/organization-govern.commands'
import { current, exchange } from '../../src/interfaces/web/identity.server'
import { changeStatus, manage } from '../../src/interfaces/web/governance.server'
import { workforceOperation } from '../../src/interfaces/web/operations.server'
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
    const policy = {
      action: 'proposePolicy',
      organizationId: org,
      previous: '',
      bases: [
        {
          family: 'ENG',
          positionBps: 2500,
          gradeBps: 500,
          base: 40000,
          overrides: [{ code: 'ENG32', formula: '=ENG31 * 1.08' }],
        },
      ],
    }
    await expect(workforceOperation(b.token, policy)).rejects.toThrow()
    await expect(workforceOperation(a.token, policy)).rejects.toThrow()
    await expect(
      workforceOperation(a.token, {
        action: 'createGrade',
        organizationId: org,
        name: 'old',
        code: 'OLD',
        rank: 1,
      }),
    ).rejects.toThrow()
    await workspace(a.token, {
      org,
      op: 'positions',
      action: 'configureTeam',
      team: '',
      code: 'ENG',
      name: '工程部',
      key: crypto.randomUUID(),
      revision: 0,
    })
    for (const code of ['ENG3', 'ENG4'])
      await workspace(a.token, {
        org,
        op: 'positions',
        action: 'saveEntry',
        code,
        name: code,
        active: true,
        maxGrade: 9,
        key: crypto.randomUUID(),
        revision: 0,
      })
    await expect(
      workforceOperation(a.token, { action: 'view', organizationId: org }),
    ).resolves.toMatchObject({
      attendance: null,
      members: [{ id: a.userId, label: a.userId }],
      pendingPolicies: [],
      pay: [],
      catalog: ['ENG', ...Array.from({ length: 9 }, (_, i) => 'ENG' + (i + 1))].map((code) => ({
        code,
      })),
    })
    await expect(
      workforceOperation(b.token, { action: 'view', organizationId: org }),
    ).rejects.toThrow('Denied')
    const propose = async (data: object) =>
      ((await workforceOperation(a.token, data)) as { id: string }).id
    const id1 = await propose(policy),
      stale = await propose(policy)
    const decision = {
      action: 'decidePolicy',
      organizationId: org,
      id: id1,
      status: 'approved',
      reason: 'reviewed',
      consent: '',
      review: [],
    }
    await expect(workforceOperation(a.token, decision)).rejects.toThrow()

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
      members: [],
    })
    await run(a.token, 'owner', b.userId)
    const view = async () =>
      (await workforceOperation(b.token, { action: 'view', organizationId: org })) as {
        pay: Array<{ accountId: string; rate: number; assignmentId: string; jobCode: string }>
        pendingPolicies: Array<{ id: string }>
      }
    expect((await view()).pendingPolicies).toHaveLength(2)
    await workforceOperation(b.token, decision)
    await expect(
      workforceOperation(a.token, { action: 'view', organizationId: org }),
    ).resolves.toMatchObject({
      policy: {
        rates: expect.arrayContaining([expect.objectContaining({ jobCode: 'ENG32', rate: 67500 })]),
      },
    })
    await expect(workforceOperation(b.token, { ...decision, id: stale })).rejects.toThrow('Stale')
    await expect(workforceOperation(b.token, decision)).rejects.toThrow()
    await manage(a.token, { op: 'team', org, team: 'eng', action: 'add', target: b.userId })
    const position = (action: string, extra: object) => ({
      op: 'positions',
      action,
      org,
      team: 'eng',
      user: b.userId,
      key: crypto.randomUUID(),
      ...extra,
    })
    const assign = position('assign', { jobCode: 'ENG39' })
    await expect(workspace(a.token, assign)).rejects.toThrow()
    const start = { ...assign, quote: { policyId: id1, previousRate: 0, rate: 92341, consent: '' } }
    await workspace(a.token, start)
    await workspace(a.token, start)
    await expect(
      workspace(a.token, { op: 'positions', action: 'list', org }),
    ).resolves.toMatchObject({ previousRates: [{ user: b.userId, rate: 92341 }] })
    const initial = (await view()).pay
    expect(initial).toMatchObject([{ rate: 92341, jobCode: 'ENG39' }])
    const change = position('transfer', {
      assignmentId: initial[0].assignmentId,
      jobCode: 'ENG41',
      reason: '升職',
    })
    const quote = { policyId: id1, previousRate: 92341, rate: 78125, consent: '' }
    await expect(workspace(a.token, { ...change, quote })).rejects.toThrow()
    await expect(
      workspace(a.token, { ...change, quote: { ...quote, previousRate: 1 } }),
    ).rejects.toThrow()
    expect((await view()).pay).toEqual(initial)
    const approved = { ...change, quote: { ...quote, consent: 'HR-01' } }
    await workspace(a.token, approved)
    await workspace(a.token, approved)
    const changed = (await view()).pay
    expect(changed).toMatchObject([{ rate: 78125, jobCode: 'ENG41' }])
    expect(changed[0].assignmentId).not.toBe(initial[0].assignmentId)
    const id2 = await propose({
      ...policy,
      previous: id1,
      bases: [{ family: 'ENG', positionBps: 2500, gradeBps: 500, base: 32000 }],
    })
    const update = { ...decision, id: id2, review: changed }
    await expect(
      workforceOperation(b.token, { ...update, review: initial, consent: 'HR-02' }),
    ).rejects.toThrow()
    await expect(workforceOperation(b.token, update)).rejects.toThrow()
    await workforceOperation(b.token, { ...update, consent: 'HR-02' })
    expect((await view()).pay).toMatchObject([{ rate: 62500 }])
    await workspace(
      a.token,
      position('end', { assignmentId: changed[0].assignmentId, reason: '離任' }),
    )
    expect((await view()).pay).toEqual([])
    const history = (
      await db.collection('operationsCompensations').where('organizationId', '==', org).get()
    ).docs
      .map((d) => d.data())
      .sort((x, y) => x.effectiveFrom - y.effectiveFrom)
    expect(history).toMatchObject([
      { policyId: id1, rate: 92341 },
      { policyId: id1, rate: 78125, consent: 'HR-01' },
      { policyId: id2, rate: 62500 },
      { ended: true },
    ])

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
    for (const name of ['operationsPayPolicies', 'operationsCompensations'])
      for (const doc of (await db.collection(name).where('organizationId', '==', org).get()).docs)
        await doc.ref.delete()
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
        await createOrganization(
          registry(db, tx, teamDirectory(db, tx), membershipStore(db, tx)),
          organizationHandles(accounts(db, tx)),
          userId,
          {
            org: slug,
            name: 'Race',
          },
        )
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
