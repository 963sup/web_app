import { botAccount } from '../../src/interfaces/messaging/bot-account.server'
import { expect, test } from 'vitest'
import { exchange } from '../../src/interfaces/web/identity.server'
import { manage } from '../../src/interfaces/web/governance.server'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'

test('attendance transaction and movement', async () => {
  expect(process.env.WEB_APP_ENV).toBe('local')
  const db = connectFirebase('demo-web-app').firestore
  const subject = crypto.randomUUID()
  const proof = (id = subject) => ({
    provider: 'telegram' as const,
    issuer: 'demo',
    subject: id,
    proof: crypto.randomUUID(),
  })
  const a = await exchange('register', proof(), null)
  const b = await exchange('register', proof(crypto.randomUUID()), null)
  const org = 'o' + subject.slice(0, 12)
  const other = org + 'x'

  const send = (action: string, data: Record<string, string | number> = {}, token = a.token) =>
    manage(token, {
      op: 'attendance',
      org,
      action,
      id: crypto.randomUUID(),
      lat: 23,
      lng: 120,
      accuracy: 5,
      captured: Date.now(),
      ...data,
    })
  const clock = Date.now()
  const run = (action: string, data: Record<string, string> = {}) =>
    manage(a.token, {
      op: 'operations',
      org,
      action,
      start: clock - 50000,
      end: clock + 600000,
      ...data,
    }) as Promise<{ id: string }>
  try {
    await manage(a.token, { op: 'create', org, name: 'Test' })
    const worker = await run('worker', { name: 'A', target: a.userId })
    const term = await run('engage', { target: worker.id })
    const site = crypto.randomUUID()
    await send('place', { id: site, name: 'Gate', radius: 100 })
    const create = async (name: string) => {
      await manage(a.token, {
        op: 'repository',
        action: 'create',
        kind: 'organization',
        ownerId: org,
        name,
        description: 'test',
      })
      await send('attach', { site, destination: name })
      const job = await run('assign', {
        id: crypto.randomUUID(),
        target: term.id,
        destination: name,
      })
      return job.id
    }
    const job = await create('first'),
      target = await create('second')
    await expect(send('enter', { job, site }, b.token)).rejects.toThrow()
    await expect(send('enter', { job, site, lat: 24 })).rejects.toThrow()
    const race = await Promise.allSettled([
      send('enter', { job, site }),
      send('enter', { job, site }),
    ])
    expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    const id = crypto.randomUUID()
    await send('pause', { id })
    await send('pause', { id })
    await expect(send('resume', { id })).rejects.toThrow()
    await expect(
      botAccount('telegram', 'demo', subject, { org, action: 'resume', id: crypto.randomUUID() }),
    ).resolves.toBe('working')
    await expect(send('status')).resolves.toMatchObject({ state: 'working' })

    await expect(send('move', { job, site })).rejects.toThrow()
    await send('move', { job: target, site })
    await expect(send('arrive', { lat: 24 })).rejects.toThrow()
    await expect(send('status')).resolves.toMatchObject({ state: 'moving' })
    await send('arrive')
    await send('move', { job, site })
    await send('abort')
    await expect(send('status')).resolves.toMatchObject({ state: 'off' })
    await send('enter', { job, site })
    await send('editPlace', { id: site, name: 'Moved', lat: 24, radius: 100 })
    await send('disable', { site })
    await run('complete', { id: job })
    await expect(send('pause')).rejects.toThrow()
    await send('leave')
    const log = (await send('history')) as { rows: Array<{ action: string }> }
    expect(log.rows.map((r) => r.action)).toEqual([
      'leave',
      'enter',
      'abort',
      'move',
      'arrive',
      'move',
      'resume',
      'pause',
      'enter',
    ])
    expect(JSON.stringify(log)).not.toContain('accuracy')
    const changes = await db.collection('operations').doc(org).collection('changes').get()
    expect(changes.docs[0].data()).toMatchObject({
      location: { lat: 23, version: 1 },
      evidence: { lat: 23, accuracy: 5 },
    })
    expect(changes.docs[3].data().movement).toBe(changes.docs[2].data().movement)
    expect(changes.docs[4].data().session).toBe(changes.docs[3].data().session)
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
