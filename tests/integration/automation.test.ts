import { processClosure } from '../../src/interfaces/web/actions.server'
import type { OutboxEvent } from '../../src/platform/execution/outbox.contract'
import { flushNotificationOutbox } from '../../src/interfaces/web/notifications.server'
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
    expect(await list()).toMatchObject({
      runs: [],
      flows: [{ canRun: true, nextEnabled: false, approvalAction: null }],
    })
    await expect(call('actions', 'list', {}, b.token)).resolves.toMatchObject({
      flows: [{ canRun: false, nextEnabled: null, approvalAction: null }],
    })
    const run = (
      preview = false,
      requestId: string = crypto.randomUUID(),
      token = a.token,
      revision = 1,
    ) => call('actions', 'run', { repositoryId, id, revision, requestId, preview }, token)
    await expect(run(false, crypto.randomUUID(), b.token)).resolves.toHaveProperty('error')
    await call('issue', 'createLabel', { title: 'bug' })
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
    const edit = { ...config, id, generation: 1, name: 'New' }
    const competing = await Promise.all(
      ['One', 'Two'].map((name) => call('actions', 'edit', { ...edit, name })),
    )
    expect(competing.filter((v) => v && typeof v === 'object' && 'error' in v)).toHaveLength(1)
    await expect(call('actions', 'edit', edit)).resolves.toHaveProperty('error')
    await call('actions', 'toggle', { repositoryId, id, generation: 2, active: false })
    await expect(run(false, crypto.randomUUID(), a.token, 2)).resolves.toHaveProperty('error')
    await call('actions', 'toggle', { repositoryId, id, generation: 3, active: true })
    expect((await list()).runs[0]).toMatchObject({ flow: { revision: 1, name: 'Check' } })
    const versions = await root.collection('workflows').doc(id).collection('versions').get()
    expect(versions.size).toBe(2)
    expect(versions.docs[0].data()).not.toHaveProperty('approval')
    const deniedRecovery = async (token: string, restrict: () => Promise<unknown>) => {
      const request = crypto.randomUUID()
      await run(false, request, token, 2)
      const pending = root.collection('runs').doc(request)
      const original = (await pending.get()).data()
      await restrict()
      for (const status of ['queued', 'in_progress']) {
        await pending.set({
          ...original,
          status,
          ended: null,
          result: null,
          conclusion: null,
          failure: null,
          errorKind: null,
        })
        await expect(run(false, request, token, 2)).resolves.toHaveProperty('error')
        expect((await pending.get()).get('conclusion')).toBe('failure')
      }
    }
    await deniedRecovery(b.token, () => admin('grant', 'read'))
    const tracking = db.collection('issueMilestoneTracking').doc(repositoryId + '_' + ms.id)
    await tracking.update({ number: -1 })
    await run(false, crypto.randomUUID(), a.token, 2)
    expect((await list()).runs[0]).toMatchObject({
      conclusion: 'failure',
      failure: 'inspect',
      result: null,
    })
    await tracking.update({ number: 3 })
    const next = (await call('milestone', 'create', { title: 'Event' })) as { id: string }
    await call('issue', 'create', { title: 'Waiting', milestoneNumber: 2 })
    const cfg = {
      ...config,
      milestone: next.id,
      closed: true,
      assignees: [owner, b.userId, b.userId],
    }
    await expect(
      call('actions', 'create', {
        ...cfg,
        assignees: Array.from({ length: 11 }, () => crypto.randomUUID()),
      }),
    ).resolves.toHaveProperty('error')
    const create = async () => ((await call('actions', 'create', cfg)) as { id: string }).id
    const x = await create(),
      y = await create()
    const approve = (flow: string) =>
      call('actions', 'approve', { repositoryId, id: flow, generation: 1 })
    const transition = (value: string) => call('milestone', 'state', { number: 2, state: value })
    const count = async () => (await list()).runs.length
    const n = await count()
    await transition('closed')
    expect(await count()).toBe(n)
    await transition('open')
    await approve(x)
    await approve(y)
    await transition('closed')
    await flushNotificationOutbox()
    expect(await count()).toBe(n + 2)
    const created = (await items()).find((item) => item.number === 5)
    expect(created).toMatchObject({
      author: '00000000-0000-4000-8000-000000000001',
      assignees: [owner, b.userId],
    })
    const messages = (
      await db.collection('outboxEvents').where('aggregateId', '==', repositoryId).get()
    ).docs.map((d) => d.data() as OutboxEvent)
    const message = messages.find(
      (m) => m.type === 'actions.milestone.closed' && m.payload.includes(x),
    )
    if (!message) throw Error('missing event')
    for (let j = 0; j < 10; j++) await processClosure(message)
    const receipt = root
      .collection('events')
      .doc('milestone.closed:' + JSON.parse(message.payload).event + ':' + x)
    const original = (await receipt.get()).data()
    if (!original) throw Error('Missing receipt')
    for (const broken of [null, crypto.randomUUID()]) {
      await receipt.set({ ...original, runId: broken })
      await expect(processClosure(message)).rejects.toThrow('actions_delivery_failed')
    }
    await receipt.set(original)
    expect(JSON.stringify(await list())).not.toContain('"grantId":')
    await transition('closed')
    const work = (await workspace(b.token, {
      op: 'myWork',
      kind: 'issues',
      scope: 'assigned',
    })) as { items: Array<{ number: number; authorLabel: string }> }
    expect(work.items).toContainEqual(
      expect.objectContaining({ number: 5, authorLabel: 'Actions Bot' }),
    )
    const inbox = (
      await db.collection('notifications').where('recipientId', '==', b.userId).get()
    ).docs.filter((d) => d.get('threadNumber') === 5 && d.get('reason') === 'assign')
    expect(inbox).toHaveLength(1)
    expect(await count()).toBe(n + 2)
    await call('issue', 'unassign', { number: 5, assignee: b.userId })
    await transition('open')
    await transition('closed')
    expect(await count()).toBe(n + 4)
    expect((await items()).find((item) => item.number === 5)?.assignees).toEqual([owner])
    await call('actions', 'revoke', { repositoryId, id: x, generation: 2 })
    await call('actions', 'edit', { ...cfg, id: y, generation: 2, name: 'Changed' })
    await transition('open')
    await transition('closed')
    expect(await count()).toBe(n + 4)
    const lost = (await call('milestone', 'create', { title: 'Loss' })) as { id: string }
    await call('issue', 'create', { title: 'Pending', milestoneNumber: 3 })
    const z = (await call('actions', 'create', { ...cfg, milestone: lost.id })) as { id: string }
    await approve(z.id)
    await admin('revoke')
    await call('actions', 'run', {
      repositoryId,
      id: z.id,
      revision: 1,
      requestId: crypto.randomUUID(),
      preview: true,
    })
    expect((await list()).runs[0]).toMatchObject({ reason: '有負責人已失去資格' })
    await call('milestone', 'state', { number: 3, state: 'closed' })
    expect((await list()).runs[0]).toMatchObject({ conclusion: 'failure', failure: 'track' })
    expect(await items()).toHaveLength(6)
    await deniedRecovery(a.token, () => admin('archive'))
    await expect(run(false, crypto.randomUUID(), a.token, 2)).resolves.toHaveProperty('error')
    const archived = await list()
    expect(archived).toMatchObject({ archived: true, canWrite: false })
    expect(archived.flows).toContainEqual(
      expect.objectContaining({ canRun: false, approvalAction: null, nextEnabled: null }),
    )
    expect(await items()).toHaveLength(6)
    expect(
      (await db.collection('auditLogs').where('scope.id', '==', repositoryId).get()).size,
    ).toBeGreaterThan(10)
  } finally {
    if (repositoryId) {
      await db.collection('issueLabels').doc(repositoryId).delete()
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
