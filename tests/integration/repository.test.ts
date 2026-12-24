import { expect, test } from 'vitest'
import { exchange } from '../../src/interfaces/web/identity.server'
import { manage } from '../../src/interfaces/web/governance.server'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'

test('repository ownership, direct and inherited access, revocation', async () => {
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
  const run = (token: string, op: string, target = '', id = '') =>
    manage(token, { op, org, target, id, name: 'Test' })
  try {
    const team = (token: string, op: string, slug: string, parent = '', target = b.userId) =>
      manage(token, { op: 'team', action: op, org, team: slug, parent, target })
    await run(a.token, 'create')
    await manage(a.token, { op: 'create', org: other, name: 'Other' })
    await manage(a.token, { op: 'team', org: other, action: 'create', team: 'foreign' })

    const op = (
      token: string,
      action: string,
      target = '',
      level = 'read',
      owner = org,
      kind = 'organization',
    ) =>
      manage(token, {
        op: 'repository',
        action,
        ownerId: owner,
        kind,
        name: 'Roadmap',
        target,
        level,
        description: 'Ready',
      })
    const race = await Promise.allSettled([op(a.token, 'create'), op(a.token, 'create')])
    expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    await op(a.token, 'create', '', 'read', a.userId, 'personal')
    await op(a.token, 'grant', b.userId, 'read', a.userId, 'personal')
    expect(await op(b.token, 'shared')).toHaveLength(1)
    expect(await op(b.token, 'view', '', 'read', a.userId, 'personal')).toMatchObject({
      relationship: 'collaborator',
    })
    await expect(op(a.token, 'team', 'foreign', 'read', a.userId, 'personal')).rejects.toThrow()
    await expect(op(b.token, 'create', '', 'read', a.userId, 'personal')).rejects.toThrow()
    await expect(op(b.token, 'view')).rejects.toThrow()
    await expect(op(a.token, 'team', 'foreign')).rejects.toThrow()
    await expect(op(a.token, 'grant', b.userId, 'admin')).rejects.toThrow()
    await op(a.token, 'grant', b.userId)
    expect(await op(a.token, 'access')).toEqual([
      expect.objectContaining({ target: b.userId, type: 'outside' }),
    ])
    expect(await op(b.token, 'view')).toMatchObject({ permission: 'read', relationship: 'outside' })
    await expect(op(b.token, 'edit')).rejects.toThrow()
    await expect(op(b.token, 'grant', b.userId, 'write')).rejects.toThrow()
    const join = async () => {
      const { id } = (await run(a.token, 'invite', b.userId)) as { id: string }
      await run(b.token, 'accept', '', id)
    }
    await join()
    expect(await op(b.token, 'view')).toMatchObject({ relationship: 'collaborator' })
    await team(a.token, 'create', 'root')
    await team(a.token, 'create', 'child', 'root')
    await team(a.token, 'add', 'child')
    await team(a.token, 'promote', 'child')
    await op(a.token, 'team', 'root', 'write')
    expect(await op(b.token, 'view')).toMatchObject({ permission: 'write' })
    expect(await op(b.token, 'list')).toEqual([
      expect.objectContaining({ name: 'roadmap', permission: 'write' }),
    ])
    await expect(op(b.token, 'access')).rejects.toThrow()
    await op(b.token, 'edit')
    await expect(op(b.token, 'team', 'child')).rejects.toThrow()
    await op(a.token, 'unteam', 'root')
    expect(await op(b.token, 'view')).toMatchObject({ permission: 'read', description: 'Ready' })
    await op(a.token, 'revoke', b.userId)
    await expect(op(b.token, 'view')).rejects.toThrow()
    await op(a.token, 'team', 'root', 'write')
    await team(a.token, 'move', 'child', '')
    await expect(op(b.token, 'view')).rejects.toThrow()
    await team(a.token, 'delete', 'root')
    await team(a.token, 'create', 'root')
    await team(a.token, 'move', 'child', 'root')
    await expect(op(b.token, 'view')).rejects.toThrow()
    await op(a.token, 'grant', b.userId)
    expect(await op(a.token, 'access')).toEqual([
      expect.objectContaining({ target: b.userId, type: 'user' }),
    ])
    await run(a.token, 'remove', b.userId)
    expect(await op(b.token, 'list')).toEqual([])
    expect(await op(b.token, 'shared')).toHaveLength(1)
    await expect(op(b.token, 'view')).rejects.toThrow()
    await join()
    await expect(op(b.token, 'view')).rejects.toThrow()
  } finally {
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
