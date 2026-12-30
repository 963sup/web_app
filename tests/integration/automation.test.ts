import { expect, test } from 'vitest'
import { workspace } from '../../src/interfaces/web/workspace.server'
import { exchange } from '../../src/interfaces/web/identity.server'
import { manage } from '../../src/interfaces/web/governance.server'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'

test('Actions pins versions, rechecks access and deduplicates dispatch and milestone effects', async () => {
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
    const list = () =>
      call('actions', 'list') as Promise<{
        repositoryId: string
        runs: Array<{ id: string; result: { outcome: string } }>
        flows: Array<unknown>
      }>
    const empty = await list()
    repositoryId = empty.repositoryId
    expect(empty.flows).toEqual([])
    const ms = (await call('milestone', 'create', { title: 'Ship' })) as { id: string }
    const config = { repositoryId, name: 'Check', milestone: ms.id, selected: [] }
    await expect(call('actions', 'create', config, b.token)).resolves.toHaveProperty('error')
    await expect(
      call('actions', 'create', { ...config, milestone: crypto.randomUUID() }),
    ).resolves.toHaveProperty('error')
    const { id } = (await call('actions', 'create', config)) as { id: string }
    expect((await list()).runs).toEqual([])
    const run = (
      preview = false,
      requestId: string = crypto.randomUUID(),
      token = a.token,
      revision = 1,
    ) => call('actions', 'run', { repositoryId, id, revision, requestId, preview }, token)
    await expect(run(false, crypto.randomUUID(), b.token)).resolves.toHaveProperty('error')
    for (const title of ['Task A', 'Task B'])
      await call('issue', 'create', { title, milestoneNumber: 1, labels: 'bug' })
    const items = async () =>
      (await db.collection('issues').where('repositoryId', '==', repositoryId).get()).docs.map(
        (d) => d.data(),
      )
    const before = await items()
    await run()
    expect((await list()).runs[0]).toMatchObject({ result: { outcome: 'clear', count: 2 } })
    const state = (value: string) => call('milestone', 'state', { number: 1, state: value })
    await state('closed')
    const key = crypto.randomUUID()
    for (let i = 0; i < 10; i++) expect(await run(true, key)).toEqual({ runId: key })
    expect((await list()).runs).toHaveLength(2)
    expect((await list()).runs[0]).toMatchObject({ result: { outcome: 'preview', count: 2 } })
    expect(await items()).toEqual(before)
    await expect(run(false, key)).resolves.toHaveProperty('error')
    await state('open')
    await run()
    expect(await items()).toEqual(before)
    await state('closed')
    await admin('grant', 'write')
    await Promise.all([run(), run(false, crypto.randomUUID(), b.token)])
    expect(
      (await list()).runs
        .slice(0, 2)
        .map((r) => r.result.outcome)
        .sort(),
    ).toEqual(['created', 'existing'])
    expect(await items()).toHaveLength(3)
    expect(await items()).toEqual(expect.arrayContaining(before))
    const root = db.collection('repositoryActions').doc(repositoryId)
    const first = (await list()).runs[0]
    const ref = root.collection('runs').doc(first.id)
    const actor = (await ref.get()).get('actor')
    await ref.update({ result: null, conclusion: null, status: 'in_progress', ended: null })
    await run(false, first.id, actor === owner ? a.token : b.token)
    expect((await ref.get()).get('result.outcome')).toBe('existing')
    await call('issue', 'state', { number: 3, state: 'closed', reason: 'completed' })
    await run()
    expect((await list()).runs[0].result.outcome).toBe('closed')
    expect(await items()).toHaveLength(3)
    const edit = { ...config, id, revision: 1, name: 'New' }
    await call('actions', 'edit', edit)
    await expect(call('actions', 'edit', edit)).resolves.toHaveProperty('error')
    await call('actions', 'toggle', { repositoryId, id, revision: 2, active: false })
    await expect(run(false, crypto.randomUUID(), a.token, 3)).resolves.toHaveProperty('error')
    await call('actions', 'toggle', { repositoryId, id, revision: 3, active: true })
    expect((await list()).runs[0]).toMatchObject({ flow: { version: 1, name: 'Check' } })
    const interrupted = crypto.randomUUID()
    await run(false, interrupted, b.token, 4)
    const pending = root.collection('runs').doc(interrupted)
    await pending.update({ status: 'in_progress', ended: null, result: null, conclusion: null })
    await admin('grant', 'read')
    await expect(run(false, interrupted, b.token, 4)).resolves.toHaveProperty('error')
    expect((await pending.get()).get('conclusion')).toBe('failure')
    const tracking = db.collection('issueMilestoneTracking').doc(repositoryId + '_' + ms.id)
    await tracking.update({ number: -1 })
    await run(false, crypto.randomUUID(), a.token, 4)
    expect((await list()).runs[0]).toMatchObject({
      conclusion: 'failure',
      failure: 'inspect',
      result: null,
    })
    await tracking.update({ number: 3 })
    await admin('archive')
    await expect(run(false, crypto.randomUUID(), a.token, 4)).resolves.toHaveProperty('error')
    expect(await list()).toMatchObject({ archived: true, canWrite: false })
    expect(await items()).toHaveLength(3)
    expect(
      (await db.collection('auditLogs').where('scope.id', '==', repositoryId).get()).size,
    ).toBeGreaterThan(10)
  } finally {
    if (repositoryId) {
      for (const log of (
        await db.collection('auditLogs').where('scope.id', '==', repositoryId).get()
      ).docs)
        await log.ref.delete()
      await db.recursiveDelete(db.collection('repositoryActions').doc(repositoryId))
      for (const col of ['issues', 'milestones', 'issueMilestoneTracking'])
        for (const d of (await db.collection(col).where('repositoryId', '==', repositoryId).get())
          .docs)
          await d.ref.delete()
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
