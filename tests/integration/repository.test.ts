import { workspace } from '../../src/interfaces/web/workspace.server'
import { issueStore } from '../../src/modules/issues/adapters/issues-issue.outbound'
import { issue } from '../../src/modules/issues/application/issues-issue.commands'
import { openIssue } from '../../src/modules/issues/domain/issues-issue.aggregates'
import { repositoryId } from '../../src/shared/kernel/repository-id'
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
    const star = (active: boolean) =>
      workspace(b.token, { op: 'star', owner: org, repo: 'roadmap', active })
    const stars = () => workspace(b.token, { op: 'stars' })
    await Promise.all([star(true), star(true)])
    await expect(
      workspace(a.token, { op: 'repo', owner: org, repo: 'roadmap' }),
    ).resolves.toMatchObject({ starred: false, starCount: 1 })
    await expect(stars()).resolves.toEqual([{ owner: org, name: 'roadmap', permission: 'read' }])
    const [entry] = (await db.collection('repositoryStars').where('actor', '==', b.userId).get())
      .docs
    await entry.ref.update({ starredAt: null })
    try {
      await expect(stars()).rejects.toThrow('Invalid repository star')
    } finally {
      await entry.ref.set(entry.data())
    }
    const feed = () => workspace(b.token, { op: 'starFeed' })
    const follow = (action: string) =>
      workspace(b.token, { op: 'social', action, target: a.userId })
    const ownerStar = (active: boolean, owner = org) =>
      workspace(a.token, { op: 'star', owner, repo: 'roadmap', active })
    await ownerStar(true)
    await expect(feed()).resolves.toEqual({ items: [] })
    await follow('follow')
    const first = await feed()
    expect(first).toEqual({
      items: [{ user: a.userId, owner: org, name: 'roadmap', starredAt: expect.any(Number) }],
    })
    await ownerStar(true)
    await expect(feed()).resolves.toEqual(first)
    await ownerStar(true, a.userId)
    await expect(feed()).resolves.toMatchObject({ items: [{ owner: a.userId }, { owner: org }] })
    await ownerStar(false, a.userId)
    await ownerStar(false)
    await expect(feed()).resolves.toEqual({ items: [] })
    await ownerStar(true)
    await follow('unfollow')
    await expect(feed()).resolves.toEqual({ items: [] })
    await follow('follow')
    await star(false)
    await expect(stars()).resolves.toEqual([])
    await star(true)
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
    await expect(feed()).resolves.toMatchObject({ items: [{ owner: org }] })
    await op(a.token, 'revoke', b.userId)
    await expect(feed()).resolves.toEqual({ items: [] })
    await expect(stars()).resolves.toEqual([])
    await expect(star(true)).rejects.toThrow()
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
    await db
      .collection('socialFollows')
      .doc(b.userId + '_' + a.userId)
      .delete()
    for (const uid of [a.userId, b.userId]) {
      await db.collection('socialCounters').doc(uid).delete()
      for (const doc of (await db.collection('repositoryStars').where('actor', '==', uid).get())
        .docs)
        await doc.ref.delete()
    }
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

test('issue comments refresh metadata and concurrent reactions are scoped to each reader', async () => {
  expect(process.env.WEB_APP_ENV).toBe('local')
  expect(process.env.WEB_APP_FIREBASE_PROJECT).toBe('demo-web-app')
  expect(process.env.FIRESTORE_EMULATOR_HOST).toBe('127.0.0.1:18080')
  const db = connectFirebase('demo-web-app').firestore
  const repo = repositoryId(crypto.randomUUID()),
    a = crypto.randomUUID(),
    b = crypto.randomUUID()
  const item = openIssue(crypto.randomUUID(), repo, 1, a, 'Launch', '', [], 100)
  const run = (
    actor: string,
    action: string,
    reaction?: string,
    active?: boolean,
    archived = false,
  ) =>
    db.runTransaction((tx) =>
      issue(
        issueStore(db, tx),
        { next: () => Promise.reject(Error('Unexpected allocation')) },
        () =>
          actor === a || actor === b
            ? Promise.resolve({
                repositoryId: repo,
                owner: a,
                name: 'test',
                permission: 'read',
                archived,
              })
            : Promise.reject(Error('Denied')),
        actor,
        { action, number: 1, reaction, active, body: 'Ready' },
        200,
      ),
    )
  try {
    await db.runTransaction(async (tx) => {
      issueStore(db, tx).save(item)
      await Promise.resolve()
    })
    await run(b, 'comment')
    await expect(run(a, 'list')).resolves.toMatchObject({
      items: [{ commentCount: 1, updatedAt: 200 }],
    })
    await Promise.all([
      run(a, 'react', 'heart', true),
      run(a, 'react', 'heart', true),
      run(b, 'react', 'heart', true),
      run(a, 'react', 'thumbsUp', true),
    ])
    await expect(run(b, 'view')).resolves.toMatchObject({
      reactions: [
        { kind: 'thumbsUp', active: false, count: 1 },
        { kind: 'heart', active: true, count: 2 },
      ],
    })
    await run(b, 'react', 'heart', false)
    await run(b, 'react', 'heart', false)
    await expect(run(crypto.randomUUID(), 'react', 'heart', true)).rejects.toThrow('Denied')
    await expect(run(b, 'react', 'heart', true, true)).rejects.toThrow('Repository archived')
    await expect(run(a, 'react', 'bad', true)).rejects.toThrow('Invalid reaction')
    await expect(run(a, 'react', 'heart')).rejects.toThrow('Invalid reaction state')
    await expect(run(a, 'view')).resolves.toMatchObject({
      reactions: [
        { active: true, count: 1 },
        { active: true, count: 1 },
      ],
    })
  } finally {
    for (const name of ['issueComments', 'issueReactions']) {
      const rows = await db.collection(name).where('issueId', '==', item.id).get()
      await Promise.all(rows.docs.map((row) => row.ref.delete()))
    }
    await db
      .collection('issues')
      .doc(repo + '_1')
      .delete()
  }
})
