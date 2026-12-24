import { expect, test } from 'vitest'
import { exchange } from '../../src/interfaces/web/identity.server'
import { changeStatus, manage } from '../../src/interfaces/web/governance.server'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'

test('operations ownership, scheduling and isolation', async () => {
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
  const start = Date.now() + 3600000,
    end = start + 60000
  const run = (
    action: string,
    data: Record<string, string | number | undefined> = {},
    token = a.token,
  ) => manage(token, { op: 'operations', action, org, start, end, destination: 'site', ...data })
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
    const original = (await repo('view')) as { repositoryId: string }
    await repo('edit')
    expect(await repo('view')).toMatchObject({
      repositoryId: original.repositoryId,
      description: 'new',
    })
    await run('asset', { id: 'a1', name: 'Crane' })
    await expect(run('asset', { id: 'A1', name: 'New' })).rejects.toThrow()
    const book = (id: string) => run('allocate', { id, target: 'a1' })
    await expect(
      run('allocate', { target: 'a1', id: crypto.randomUUID(), destination: 'other' }),
    ).rejects.toThrow()
    for (const extra of [{ kind: 'personal' }, { ownerId: other }])
      await expect(
        run('allocate', { ...extra, id: crypto.randomUUID(), target: 'a1' }),
      ).rejects.toThrow()
    const ids = [crypto.randomUUID(), crypto.randomUUID()]
    const race = await Promise.allSettled(ids.map(book))
    expect(race.filter((x) => x.status === 'fulfilled')).toHaveLength(1)
    const id = ids[race.findIndex((x) => x.status === 'fulfilled')]
    await book(id)
    await expect(run('allocate', { id, target: 'a1', end: end + 1 })).rejects.toThrow()
    await expect(run('maintain', { id: 'a1' })).rejects.toThrow()
    await run('cancel', { id })
    await run('maintain', { id: 'a1' })
    await expect(book(crypto.randomUUID())).rejects.toThrow()
    await run('restore', { id: 'A1' })
    const live = crypto.randomUUID()
    await run('allocate', { id: live, target: 'a1', start: Date.now() - 1000 })
    await run('release', { id: live })
    await run('retire', { id: 'A1' })
    await expect(book(crypto.randomUUID())).rejects.toThrow()
    const worker = (await run('worker', { name: 'Private' })) as { id: string }
    await run('link', { id: worker.id, target: b.userId })
    await expect(run('worker', { name: 'Duplicate', target: b.userId })).rejects.toThrow()
    const term = (await run('engage', { target: worker.id })) as { id: string }
    const job = { target: term.id, id: crypto.randomUUID() }
    await expect(run('assign', { ...job, end: end + 1 })).rejects.toThrow()
    await run('assign', job)
    await expect(run('terminate', { id: term.id })).rejects.toThrow()
    expect(await run('mine', {}, b.token)).toMatchObject({ rows: [{ id: job.id }] })
    await expect(run('summary', {}, b.token)).rejects.toThrow()
    await repo('grant')
    await expect(run('workers', {}, b.token)).rejects.toThrow()
    await expect(run('assign', { ...job, id: crypto.randomUUID() }, b.token)).rejects.toThrow()
    const summary = (await run('summary', {}, b.token)) as { rows: Array<object> }
    expect(summary.rows).toHaveLength(3)
    for (const row of summary.rows)
      expect(Object.keys(row).sort()).toEqual(['closedAt', 'end', 'id', 'kind', 'start', 'status'])
    await repo('revoke')
    await expect(run('summary', {}, b.token)).rejects.toThrow()
    await run('cancel', job)
    await run('terminate', { id: term.id })
    await expect(run('assign', { ...job, id: crypto.randomUUID() })).rejects.toThrow()
    const now = Date.now()
    const active = (await run('engage', { target: worker.id, start: now - 10000 })) as {
      id: string
    }
    const work = crypto.randomUUID()
    await run('assign', { id: work, target: active.id, start: now })
    await run('complete', { id: work })
    await run('terminate', { id: active.id })
    const base = db.collection('repositories').doc('organization:' + org + ':site')
    const moved = db.collection('repositories').doc('organization:' + org + ':renamed')
    await moved.set({ ...(await base.get()).data(), name: 'renamed' })
    await base.delete()
    const history = (await run('summary', { destination: 'renamed' })) as { rows: Array<object> }
    expect(history.rows).toHaveLength(4)
    await changeStatus(a.userId, 'suspended')
    await expect(run('assets')).rejects.toThrow()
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
