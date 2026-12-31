import { expect, test } from 'vitest'
import { workspace } from '../../src/interfaces/web/workspace.server'
import { exchange } from '../../src/interfaces/web/identity.server'
import { manage } from '../../src/interfaces/web/governance.server'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'

test('repository labels and milestones authorize writes and update assigned issues', async () => {
  expect(process.env.WEB_APP_ENV).toBe('local')
  expect(process.env.WEB_APP_FIREBASE_PROJECT).toBe('demo-web-app')
  expect(process.env.FIRESTORE_EMULATOR_HOST).toBe('127.0.0.1:18080')
  const db = connectFirebase('demo-web-app').firestore
  const register = () =>
    exchange(
      'register',
      {
        provider: 'firebase',
        issuer: 'demo',
        subject: crypto.randomUUID(),
        proof: crypto.randomUUID(),
      },
      null,
    )
  const a = await register(),
    b = await register()
  const owner = a.userId,
    repo = 'roadmap'
  const admin = async (action: string, level = 'read') =>
    manage(a.token, {
      op: 'repository',
      ...(['grant', 'team', 'enterpriseTeam', 'unenterprise', 'unteam', 'revoke'].includes(action)
        ? await (async () => {
            const v = (await manage(a.token, {
              op: 'repository',
              action: 'view',
              kind: 'personal',
              ownerId: owner,
              name: repo,
            })) as { repositoryId: string; revision: number }
            return { repositoryId: v.repositoryId, revision: v.revision }
          })()
        : {}),
      kind: 'personal',
      ownerId: owner,
      name: repo,
      action,
      description: 'Ready',
      target: b.userId,
      level,
    })
  const call = (op: string, action: string, args: Record<string, unknown> = {}, token = a.token) =>
    workspace(token, { op, action, owner, repo, ...args })
  let repositoryId = ''
  try {
    await admin('create')
    await admin('grant')

    const list = () => call('issue', 'list')
    repositoryId = ((await list()) as { repositoryId: string }).repositoryId
    await expect(call('issue', 'createLabel', { title: 'bug' }, b.token)).rejects.toThrow()
    await expect(call('issue', 'createLabel', { title: 'bad', color: 'red' })).rejects.toThrow(
      'Invalid label color',
    )
    await expect(
      call('issue', 'createLabel', { title: 'bad', description: 'x'.repeat(101) }),
    ).rejects.toThrow('Invalid label description')
    await call('issue', 'createLabel', { title: 'bug', color: 'D73A4A', description: 'Fix me' })
    await expect(list()).resolves.toMatchObject({
      labelCatalog: { bug: { name: 'bug', color: '#d73a4a', description: 'Fix me' } },
      items: [],
    })
    await expect(call('issue', 'createLabel', { title: 'BUG' })).rejects.toThrow()
    await call('milestone', 'create', { title: 'Alpha' })
    await call('milestone', 'edit', {
      number: 1,
      title: 'Release',
      description: 'Ship',
      dueOn: '2027-05-01',
    })
    await call('issue', 'create', { title: 'Fix', labels: 'bug', milestoneNumber: 1 })
    await expect(call('milestone', 'delete', { number: 1 })).rejects.toThrow()
    await expect(call('milestone', 'list')).resolves.toMatchObject({
      milestones: [{ title: 'Release', description: 'Ship', openIssues: 1 }],
    })
    const before = (await list()) as { items: Array<{ updatedAt: number }> }
    await call('issue', 'editLabel', {
      labels: 'bug',
      title: 'bug',
      color: '#ffee00',
      description: 'Needs review',
    })
    await expect(list()).resolves.toMatchObject({
      items: [{ updatedAt: before.items[0].updatedAt }],
    })
    await call('issue', 'editLabel', { labels: 'bug', title: 'defect' })
    await expect(list()).resolves.toMatchObject({
      labelCatalog: { defect: { name: 'defect', color: '#ffee00', description: 'Needs review' } },
      items: [{ labels: ['defect'] }],
    })
    await expect(call('issue', 'deleteLabel', { labels: 'defect' }, b.token)).rejects.toThrow()
    await call('issue', 'deleteLabel', { labels: 'defect' })
    await expect(list()).resolves.toMatchObject({ items: [{ labels: [] }] })
    await expect(list()).resolves.toHaveProperty('labelCatalog', {})
    await expect(call('issue', 'edit', { number: 1, labels: 'defect' })).rejects.toThrow(
      'Unknown label',
    )
    await call('milestone', 'create', { title: 'Beta' })
    await call('milestone', 'delete', { number: 2 })
    await expect(call('milestone', 'list')).resolves.toMatchObject({ milestones: [{ number: 1 }] })
  } finally {
    if (repositoryId) {
      await db.collection('issueLabels').doc(repositoryId).delete()
      for (const col of ['issues', 'milestones']) {
        const rows = await db.collection(col).where('repositoryId', '==', repositoryId).get()
        await Promise.all(rows.docs.map((row) => row.ref.delete()))
      }
    }
    for (const col of ['repositories', 'repositoryGrants'])
      for (const d of (
        await db
          .collection(col)
          .where('owner', '==', 'personal:' + owner)
          .get()
      ).docs)
        await d.ref.delete()
    for (const uid of [owner, b.userId]) {
      for (const col of ['sessions', 'identities', 'proofs'])
        for (const d of (await db.collection(col).where('userId', '==', uid).get()).docs)
          await d.ref.delete()
      await db.collection('accounts').doc(uid).delete()
    }
  }
}, 60000)
