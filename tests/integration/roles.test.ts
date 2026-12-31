import { processClosure } from '../../src/interfaces/web/actions.server'
import type { OutboxEvent } from '../../src/platform/execution/outbox.contract'
import { expect, test } from 'vitest'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'
import { exchange } from '../../src/interfaces/web/identity.server'
import { manage } from '../../src/interfaces/web/governance.server'
import { workspace } from '../../src/interfaces/web/workspace.server'

test('repository operations combine direct, all-repository, parent team and policy sources', async () => {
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
    b = await register(),
    c = await register()
  const org = 'roles' + crypto.randomUUID().slice(0, 8)
  const admin = (op: string, args: Record<string, unknown> = {}, who = a) =>
    manage(who.token, { org, op, ...args })
  const settings = () =>
    admin('roleSettings') as Promise<{ revision: number; grants: Array<unknown> }>
  const change = async (op: string, args: Record<string, unknown>) =>
    admin(op, { confirmed: true, revision: (await settings()).revision, ...args })
  const assign = (target: string, level: string, previous = '', action = 'user') =>
    change('roleAssignment', { action, target, level, previous })
  const policy = (target: string, limits: Array<string> = []) =>
    change('basePermission', { target, limits, readIssues: true })
  const team = (action: string, slug: string, parent = '') =>
    admin('team', { action, team: slug, parent, target: b.userId })
  const repo = (action: string, args: Record<string, unknown> = {}, who = a, name = 'alpha') =>
    manage(who.token, {
      op: 'repository',
      kind: 'organization',
      ownerId: org,
      name,
      action,
      ...args,
    })
  const view = async () => {
    const v = (await repo('view')) as { revision: number; repositoryId: string }
    return { revision: v.revision, repositoryId: v.repositoryId }
  }
  const grant = async (level: string) =>
    repo(level ? 'grant' : 'revoke', {
      ...(await view()),
      level,
      target: b.userId,
      confirmed: true,
    })
  const call = (op: string, action: string, args: Record<string, unknown> = {}) =>
    workspace(b.token, { owner: org, repo: 'alpha', op, action, ...args })
  const join = async () => {
    const invite = (await admin('invite', { target: b.userId })) as { id: string }
    await admin('accept', { id: invite.id }, b)
  }
  let id = ''
  try {
    await admin('create', { name: 'QA' })
    await repo('create')
    id = (await view()).repositoryId
    await join()
    await expect(admin('roleSettings', {}, b)).rejects.toThrow()
    await expect(assign(c.userId, 'admin')).rejects.toThrow()
    expect(
      (await db.collection('auditLogs').where('scope.id', '==', a.userId).get()).docs.some(
        (d) => d.get('outcome') === 'denied' && d.get('action') === 'organization.role-assigned',
      ),
    ).toBe(true)
    await expect(admin('member', { target: a.userId })).rejects.toThrow()
    await policy('read')
    await expect(repo('view', {}, c)).rejects.toThrow()
    await call('issue', 'create', { title: 'Verify' })
    await expect(
      call('issue', 'create', { title: 'Forbidden', assignees: [a.userId] }),
    ).rejects.toThrow()
    await expect(call('issue', 'assign', { number: 1, assignee: a.userId })).rejects.toThrow()
    await policy('triage')
    await call('issue', 'assign', { number: 1, assignee: a.userId })
    await expect(call('milestone', 'create', { title: 'Blocked' })).rejects.toThrow()
    await policy('none')
    await team('create', 'quality')
    await team('create', 'child', 'quality')
    await team('add', 'child')
    await assign('quality', 'moderate', '', 'team')
    await repo('create', {}, a, 'beta')
    await expect(repo('view', {}, b, 'beta')).resolves.toMatchObject({ permission: 'moderate' })
    const target = (await call('milestone', 'create', { title: 'Review' })) as { id: string }
    const ownerCall = (op: string, action: string, args: Record<string, unknown>) =>
      workspace(a.token, { owner: org, repo: 'alpha', op, action, ...args })
    await ownerCall('issue', 'create', { title: 'Pending', milestoneNumber: 1 })
    const flow = (await ownerCall('actions', 'create', {
      name: 'Check',
      repositoryId: id,
      selected: [],
      closed: true,
      milestone: target.id,
      assignees: [b.userId],
    })) as { id: string }
    const approval = { repositoryId: id, id: flow.id, generation: 1 }
    await expect(call('actions', 'approve', approval)).resolves.toHaveProperty('error')
    await ownerCall('actions', 'approve', approval)
    await call('milestone', 'state', { number: 1, state: 'closed' })
    await expect(call('actions', 'list')).resolves.toMatchObject({ canWrite: false })
    await expect(call('actions', 'list')).resolves.toMatchObject({
      runs: [{ conclusion: 'success', result: { outcome: 'created' } }],
    })
    const stale = await view()
    await grant('write')
    await expect(call('actions', 'revoke', { ...approval, generation: 2 })).resolves.toHaveProperty(
      'error',
    )
    await expect(repo('grant', { ...stale, target: b.userId, level: 'maintain' })).rejects.toThrow()
    await expect(repo('view', {}, b)).resolves.toMatchObject({
      abilities: { write: true, moderate: true },
    })
    await expect(call('actions', 'list')).resolves.toMatchObject({ canWrite: true })
    await grant('')
    await expect(call('actions', 'list')).resolves.toMatchObject({ canWrite: false })
    await assign(b.userId, 'maintain')
    await assign(b.userId, 'maintain')
    expect((await settings()).grants).toHaveLength(2)
    await repo('edit', { description: 'Ready' }, b)
    await expect(repo('access', {}, b)).rejects.toThrow()
    await assign(b.userId, 'admin', 'maintain')
    await expect(admin('roleSettings', {}, b)).rejects.toThrow()
    await expect(
      repo('grant', { ...(await view()), target: c.userId, level: 'read' }, b),
    ).rejects.toThrow()
    const restricted = {
      transfer: false,
      visibility: false,
      outside: false,
      delete: false,
      actions: false,
    }
    await expect(repo('view', {}, b)).resolves.toMatchObject({ controls: restricted })
    for (const key of Object.keys(restricted)) {
      await policy('none', [key])
      await expect(repo('view', {}, b)).resolves.toMatchObject({
        controls: { ...restricted, [key]: true },
      })
    }
    const second = (await call('milestone', 'create', { title: 'Queued' })) as { id: string }
    const queued = (await ownerCall('actions', 'create', {
      name: 'Delegated',
      repositoryId: id,
      selected: [],
      closed: true,
      milestone: second.id,
    })) as { id: string }
    await call('actions', 'approve', { id: queued.id, generation: 1, repositoryId: id })
    await call('milestone', 'state', { number: 2, state: 'closed' })
    const root = db.collection('repositoryActions').doc(id)
    const job = (await root.collection('runs').where('workflowId', '==', queued.id).get()).docs[0]
    expect(job.get('conclusion')).toBe('success')
    const event = (await db.collection('outboxEvents').where('aggregateId', '==', id).get()).docs
      .map((d) => d.data() as OutboxEvent)
      .find((m) => m.payload.includes(queued.id))
    if (!event) throw Error('Missing closure')
    const deniedRecovery = async () => {
      for (const status of ['queued', 'in_progress']) {
        await job.ref.set({
          ...job.data(),
          status,
          ended: null,
          result: null,
          conclusion: null,
          failure: null,
          errorKind: null,
        })
        await processClosure(event)
        expect((await job.ref.get()).get('conclusion')).toBe('failure')
      }
    }
    await ownerCall('issue', 'create', { title: 'Late', milestoneNumber: 2 })
    // Simulate the persisted ownership epoch after transfer away and back.
    const records = db.collection('repositories')
    const [repository] = (await records.where('repositoryId', '==', id).get()).docs
    const previous = repository.get('ownershipRevision') ?? 0
    await repository.ref.update({ ownershipRevision: previous + 2 })
    await deniedRecovery()
    await repository.ref.update({ ownershipRevision: previous })
    await policy('none', ['outside'])
    await deniedRecovery()
    expect(
      (
        await db
          .collection('issueMilestoneTracking')
          .doc(id + '_' + second.id)
          .get()
      ).exists,
    ).toBe(false)
    await repo('grant', { ...(await view()), target: c.userId, level: 'read' }, b)
    await expect(repo('view', {}, c)).resolves.toMatchObject({ relationship: 'outside' })
    await policy('none')
    await expect(repo('visibility', { target: 'private' }, b)).rejects.toThrow()
    const rev = (await settings()).revision
    const race = await Promise.allSettled(
      ['read', 'write'].map((level) =>
        admin('roleAssignment', {
          revision: rev,
          action: 'user',
          target: b.userId,
          previous: 'admin',
          level,
          confirmed: true,
        }),
      ),
    )
    expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    await admin('remove', { target: b.userId })
    await join()
    await expect(repo('view', {}, b)).rejects.toThrow()
    await team('move', 'child')
    await team('delete', 'quality')
    await team('create', 'quality')
    await team('add', 'quality')
    await expect(repo('view', {}, b)).rejects.toThrow()
    await grant('moderate')
    await repo('archive')
    await expect(call('milestone', 'create', { title: 'Archive' })).rejects.toThrow()
    const audit = await db.collection('auditLogs').where('scope.id', '==', org).get()
    expect(
      audit.docs.some(
        (d) =>
          d.get('action') === 'organization.role-assigned' && d.get('summary.next') === 'admin',
      ),
    ).toBe(true)
  } finally {
    for (const [col, field, value] of [
      ['issues', 'repositoryId', id],
      ['milestones', 'repositoryId', id],
      ['repositories', 'owner', 'organization:' + org],
      ['repositoryGrants', 'owner', 'organization:' + org],
      ['auditLogs', 'scope.id', org],
      ['invitations', 'org', org],
      ['memberships', 'org', org],
    ])
      for (const doc of (await db.collection(col).where(field, '==', value).get()).docs)
        await doc.ref.delete()
    if (id) await db.recursiveDelete(db.collection('repositoryActions').doc(id))
    await db.recursiveDelete(db.collection('organizations').doc(org))
    await db.collection('handles').doc(org).delete()
    for (const user of [a, b, c]) {
      for (const doc of (
        await db.collection('auditLogs').where('scope.id', '==', user.userId).get()
      ).docs)
        await doc.ref.delete()
      for (const col of ['sessions', 'identities', 'proofs'])
        for (const doc of (await db.collection(col).where('userId', '==', user.userId).get()).docs)
          await doc.ref.delete()
      await db.collection('accounts').doc(user.userId).delete()
    }
  }
}, 60000)
