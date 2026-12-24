import { expect, test } from 'vitest'
import { exchange } from '../../src/interfaces/web/identity.server'
import { manage } from '../../src/interfaces/web/governance.server'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'

test('resource ledgers, revisions and effective seats', async () => {
  expect(process.env.WEB_APP_ENV).toBe('local')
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
  const start = Date.now() - 10000,
    end = start + 3600000
  const run = (
    action: string,
    data: Record<string, string | number | undefined> = {},
    token = a.token,
  ) =>
    manage(token, {
      op: 'resource',
      action,
      org,
      requestId: crypto.randomUUID(),
      start,
      end,
      destination: 'site',
      ...data,
    })
  const repo = (action: string) =>
    manage(a.token, {
      op: 'repository',
      action,
      kind: 'organization',
      ownerId: org,
      name: 'site',
      target: b.userId,
      level: 'read',
      description: 'new',
    })
  try {
    await manage(a.token, { op: 'create', org, name: 'Test' })
    await repo('create')

    const create = async (action: string, data = {}) =>
      ((await run(action, { name: 'Resource', ...data })) as { id: string }).id
    const budget = await create('budget', { amount: 100, currency: 'USD' })
    await expect(run('budgets', {}, b.token)).rejects.toThrow()
    await expect(run('budgets')).resolves.toMatchObject({ rows: [{ id: budget }] })
    const allocate = { id: budget, amount: 60, currency: 'USD' }
    await expect(run('fund', allocate, b.token)).rejects.toThrow()
    const race = await Promise.allSettled([run('fund', allocate), run('fund', allocate)])
    expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    const funded = race.find((r) => r.status === 'fulfilled')!.value as { id: string }
    await expect(run('balance', { id: budget })).resolves.toMatchObject({ available: 40 })
    await expect(run('funds', { id: budget })).resolves.toMatchObject({ rows: [{ id: funded.id }] })
    await expect(run('closeBudget', { id: budget })).rejects.toThrow()
    await run('unfund', { id: budget, target: funded.id })
    await run('closeBudget', { id: budget })
    await expect(run('fund', allocate)).rejects.toThrow()
    const id = await create('document', { body: 'one' })
    await expect(run('version', { id }, b.token)).rejects.toThrow()

    await repo('grant')
    await expect(run('documents', {}, b.token)).resolves.toMatchObject({ rows: [{ id }] })
    await expect(run('publish', { id, body: 'no', version: 1 }, b.token)).rejects.toThrow()
    await repo('revoke')
    await expect(run('documents', {}, b.token)).rejects.toThrow()
    const edit = { id, version: 1, body: 'two', requestId: crypto.randomUUID() }
    await run('publish', edit)
    await run('publish', edit)
    await expect(run('publish', { ...edit, body: 'changed' })).rejects.toThrow()
    await expect(run('publish', { ...edit, requestId: crypto.randomUUID() })).rejects.toThrow()
    await expect(run('version', { id, version: 1 })).resolves.toMatchObject({ body: 'one' })
    await expect(run('version', { id })).resolves.toMatchObject({ body: 'two', version: 2 })
    const publications = await Promise.allSettled(
      ['a', 'b'].map((body) => run('publish', { id, version: 2, body })),
    )
    expect(publications.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    await run('archive', { id })
    await expect(run('publish', { id, version: 3, body: 'four' })).rejects.toThrow()
    const license = await create('license', { seats: 1 })
    const seat = { id: license, target: b.userId }
    await expect(run('seat', seat)).rejects.toThrow()
    const join = async () => {
      const invite = (await manage(a.token, { op: 'invite', org, target: b.userId })) as {
        id: string
      }
      await manage(b.token, { op: 'accept', org, id: invite.id })
    }
    await join()
    const seats = await Promise.allSettled([
      run('seat', seat),
      run('seat', { id: license, target: a.userId }),
    ])
    expect(seats.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    if (seats[1].status === 'fulfilled') {
      await run('unseat', { id: license, target: a.userId })
      await run('seat', seat)
    }
    await expect(run('availability', { id: license })).resolves.toMatchObject({ available: 0 })
    await expect(run('seat', seat)).rejects.toThrow()
    await expect(run('seat', { id: license, target: a.userId })).rejects.toThrow()
    await expect(run('entitlement', { id: license }, b.token)).resolves.toMatchObject({
      active: true,
    })
    await manage(a.token, { op: 'remove', org, target: b.userId })
    await join()
    await expect(run('entitlement', { id: license }, b.token)).resolves.toMatchObject({
      active: false,
    })
    await run('seat', { id: license, target: a.userId })
    await run('unseat', { id: license, target: a.userId })
    await run('terminateLicense', { id: license })
    await expect(run('seat', seat)).rejects.toThrow()
  } finally {
    await db.recursiveDelete(db.collection('operations').doc(org))
    for (const owner of ['organization:' + org, 'personal:' + a.userId]) {
      for (const col of ['repositories', 'repositoryGrants']) {
        const docs = await db.collection(col).where('owner', '==', owner).get()
        await Promise.all(docs.docs.map((d) => d.ref.delete()))
      }
    }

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
