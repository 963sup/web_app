import { workforceOperation } from '../../src/interfaces/web/operations.server'
import { capabilities } from '../../src/modules/collaboration/domain/collaboration-repository.aggregates'
import { workspace } from '../../src/interfaces/web/workspace.server'
import { issueStore } from '../../src/modules/issues/adapters/issues-issue.outbound'
import { issue } from '../../src/modules/issues/application/issues-issue.commands'
import { openIssue } from '../../src/modules/issues/domain/issues-issue.aggregates'
import { startDiscussion } from '../../src/modules/discussions/domain/discussions-discussion.aggregates'
import { repositoryId } from '../../src/shared/kernel/repository-id'
import { expect, test, vi } from 'vitest'
import { exchange } from '../../src/interfaces/web/identity.server'
import { manage } from '../../src/interfaces/web/governance.server'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'

test('repository ownership, direct and inherited access, revocation', async () => {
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

    const op = async (
      token: string,
      action: string,
      target = '',
      level = 'read',
      owner = org,
      kind = 'organization',
    ) =>
      manage(token, {
        op: 'repository',
        ...(['grant', 'team', 'enterpriseTeam', 'unenterprise', 'unteam', 'revoke'].includes(action)
          ? await (async () => {
              const v = (await manage(token, {
                op: 'repository',
                action: 'view',
                kind,
                ownerId: owner,
                name: 'Roadmap',
              })) as { repositoryId: string; revision: number }
              return { repositoryId: v.repositoryId, revision: v.revision }
            })()
          : {}),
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
    const site = { organizationId: org, repositoryName: 'roadmap' }
    const lookup = { ...site, action: 'resolveWorkplace', address: '測試路 1 號' }
    const repoView = (await op(a.token, 'view')) as { repositoryId: string }
    const geocode = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ status: 'ZERO_RESULTS', results: [] }))
      .mockResolvedValueOnce(
        Response.json({
          status: 'OK',
          results: [
            {
              formatted_address: lookup.address,
              geometry: { location_type: 'ROOFTOP', location: { lat: 24, lng: 120 } },
            },
          ],
        }),
      )
    vi.stubEnv('GOOGLE_MAPS_API_KEY', 'mock-only')
    vi.stubGlobal('fetch', geocode)
    try {
      await expect(workforceOperation(b.token, lookup)).rejects.toThrow()
      expect(geocode).not.toHaveBeenCalled()
      await expect(workforceOperation(a.token, lookup)).rejects.toThrow('Address not unique')
      await expect(workforceOperation(a.token, lookup)).resolves.toEqual({
        latitude: 24,
        longitude: 120,
        formattedAddress: lookup.address,
      })
      const fence = {
        mode: 'geofence_required',
        address: lookup.address,
        latitude: 24,
        longitude: 120,
        radius: 80,
        maxAccuracy: 50,
      }
      await workforceOperation(a.token, {
        ...site,
        action: 'configureLocationPolicy',
        policy: fence,
      })
      await expect(
        workforceOperation(a.token, { ...site, action: 'locationPolicy' }),
      ).resolves.toEqual(fence)
    } finally {
      vi.unstubAllGlobals()
      vi.unstubAllEnvs()
      await db
        .collection('operationsAttendanceLocationPolicies')
        .doc(repoView.repositoryId)
        .delete()
    }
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
    const feedbackHome = () => workspace(b.token, { op: 'home' })
    vi.stubEnv('WEB_APP_FEEDBACK_REPOSITORY', org + '/roadmap')
    try {
      await expect(feedbackHome()).resolves.not.toHaveProperty('feedback')
      await expect(
        workspace(b.token, {
          op: 'discussion',
          action: 'create',
          owner: org,
          repo: 'roadmap',
          category: 'general',
          title: 'Feedback',
          body: 'Sample',
        }),
      ).rejects.toThrow()
      await op(a.token, 'grant', b.userId)
      await expect(feedbackHome()).resolves.toMatchObject({
        feedback: { owner: org, repo: 'roadmap' },
      })
      vi.stubEnv('WEB_APP_FEEDBACK_REPOSITORY', '')
      await expect(feedbackHome()).resolves.not.toHaveProperty('feedback')
    } finally {
      vi.unstubAllEnvs()
    }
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
    const trending = () => workspace(b.token, { op: 'weeklyTrending' })
    const weekly = (count: number) => ({ owner: org, name: 'roadmap', count })
    await expect(trending()).resolves.toEqual({ items: [weekly(1)] })
    for (const starredAt of [Date.now() - 8 * 86400000, Date.now() + 86400000]) {
      await entry.ref.update({ starredAt })
      await expect(trending()).resolves.toEqual({ items: [] })
    }
    await entry.ref.update({ starredAt: null })
    try {
      await expect(stars()).rejects.toThrow('Invalid repository star')
    } finally {
      await entry.ref.set(entry.data())
    }
    const recommend = (token: string) => workspace(token, { op: 'recommendedRepos' })
    await expect(recommend(a.token)).resolves.toEqual({ items: [] })
    const feed = () => workspace(b.token, { op: 'activityFeed' })
    const follow = (action: string) =>
      workspace(b.token, { op: 'social', action, target: a.userId })
    const ownerStar = (active: boolean, owner = org) =>
      workspace(a.token, { op: 'star', owner, repo: 'roadmap', active })
    await ownerStar(true)
    await expect(feed()).resolves.toEqual({ items: [] })
    await follow('follow')
    const first = await feed()
    expect(first).toEqual({
      items: [
        {
          kind: 'star',
          user: a.userId,
          owner: org,
          name: 'roadmap',
          createdAt: expect.any(Number),
        },
      ],
    })
    await ownerStar(true)
    await expect(feed()).resolves.toEqual(first)
    await ownerStar(true, a.userId)
    const personal = { owner: a.userId, name: 'roadmap', count: 1 }
    await expect(trending()).resolves.toEqual({ items: [weekly(2), personal] })
    await star(false)
    await expect(trending()).resolves.toEqual({ items: [personal, weekly(1)] })
    await star(true)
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
    const track = (active: boolean) => workspace(b.token, { op: 'followOrganization', org, active })
    await expect(track(true)).rejects.toThrow()
    const choices = (token: string) => workspace(token, { op: 'repo', owner: org, repo: 'roadmap' })
    await expect(choices(a.token)).resolves.toMatchObject({ grantChoices: { members: [] } })
    const outside = await choices(b.token)
    expect(outside).not.toHaveProperty('repositoryId')
    expect(outside).not.toHaveProperty('ownerId')
    expect(outside).not.toHaveProperty('counts.projects')
    expect(outside).toMatchObject({
      grants: [],
      canManageAccess: false,
      canGrantTeam: false,
      grantLevels: [],
      archiveAction: null,
      starred: true,
      counts: { issues: 0, discussions: 0, watchers: 0 },
    })
    await join()
    await expect(choices(b.token)).resolves.toMatchObject({ counts: { projects: 0 } })
    await expect(choices(a.token)).resolves.toMatchObject({
      grantChoices: { members: [] },
    })
    await expect(choices(b.token)).resolves.toMatchObject({ grantChoices: { members: [] } })
    expect(await op(b.token, 'view')).toMatchObject({ relationship: 'collaborator' })
    await team(a.token, 'create', 'root')
    await team(a.token, 'create', 'child', 'root')
    await team(a.token, 'add', 'child')
    await team(a.token, 'promote', 'child')
    await op(a.token, 'team', 'root', 'write')
    await expect(choices(a.token)).resolves.toMatchObject({
      canManageAccess: true,
      canGrantTeam: true,
      grantLevels: ['read', 'triage', 'moderate', 'write', 'maintain', 'admin'],
      grants: expect.arrayContaining([
        expect.objectContaining({ target: 'root', changeAction: 'team', removeAction: 'unteam' }),
      ]),
      grantChoices: { teams: ['child'], members: [] },
    })
    expect(await op(b.token, 'view')).toMatchObject({ permission: 'write' })
    expect(await op(b.token, 'list')).toEqual([
      expect.objectContaining({ name: 'roadmap', permission: 'write' }),
    ])
    await expect(op(b.token, 'access')).rejects.toThrow()
    await expect(op(b.token, 'edit')).rejects.toThrow()
    await op(a.token, 'edit')
    await expect(op(b.token, 'team', 'child')).rejects.toThrow()
    await op(a.token, 'unteam', 'root')
    await expect(choices(a.token)).resolves.toMatchObject({
      grantChoices: { teams: expect.arrayContaining(['root', 'child']) },
    })
    expect(await op(b.token, 'view')).toMatchObject({ permission: 'read', description: 'Ready' })
    await expect(feed()).resolves.toMatchObject({ items: [{ owner: org }] })
    await expect(trending()).resolves.toEqual({ items: [weekly(2)] })
    const sibling = { op: 'repository', kind: 'organization', ownerId: org, name: 'sibling' }
    await manage(a.token, { ...sibling, action: 'create', description: '' })
    const setSource = (token: string, target: string, scope = org) =>
      manage(token, { op: 'discussionSource', org: scope, target })
    const overview = (token: string) => workspace(token, { op: 'owner', owner: org })
    await expect(setSource(b.token, 'roadmap')).rejects.toThrow()
    await expect(setSource(a.token, 'sibling', other)).rejects.toThrow()
    await setSource(a.token, 'roadmap')
    await expect(overview(b.token)).resolves.toMatchObject({ discussionSource: 'roadmap' })
    await Promise.all([track(true), track(true)])
    await expect(overview(b.token)).resolves.toMatchObject({ following: true })
    const edge = db.collection('organizationFollows').doc(b.userId + '_' + org)
    const since = (await edge.get()).get('createdAt')
    if (typeof since !== 'number') throw Error('Missing follow time')
    const rid = repositoryId(entry.get('repositoryId'))
    const post = (n: number, time: number) =>
      db
        .collection('discussions')
        .doc(rid + '_' + n)
        .set(
          startDiscussion(
            crypto.randomUUID(),
            rid,
            n,
            a.userId,
            'general',
            'Topic ' + n,
            'Details',
            time,
          ),
        )
    await post(1, since - 1)
    await post(2, Date.now())
    await track(true)
    expect((await edge.get()).get('createdAt')).toBe(since)
    await expect(feed()).resolves.toMatchObject({
      items: [
        { kind: 'discussion', owner: org, name: 'roadmap', number: 2, title: 'Topic 2' },
        { kind: 'star' },
      ],
    })
    await setSource(a.token, 'sibling')
    await expect(feed()).resolves.toMatchObject({ items: [{ kind: 'star' }] })
    await expect(overview(a.token)).resolves.toMatchObject({ discussionSource: 'sibling' })
    await expect(overview(b.token)).resolves.not.toHaveProperty('discussionSource')
    await expect(setSource(b.token, '')).rejects.toThrow()
    await setSource(a.token, '')
    await expect(overview(a.token)).resolves.not.toHaveProperty('discussionSource')
    await setSource(a.token, 'roadmap')
    await expect(recommend(b.token)).resolves.toEqual({ items: [] })
    await track(false)
    await track(false)
    await expect(overview(b.token)).resolves.toMatchObject({ following: false })
    await expect(feed()).resolves.toMatchObject({ items: [{ kind: 'star' }] })
    await track(true)
    await post(3, Date.now())
    await expect(feed()).resolves.toMatchObject({ items: [{ number: 3 }, { kind: 'star' }] })
    const siblingView = (await manage(a.token, { ...sibling, action: 'view' })) as {
      repositoryId: string
      revision: number
    }
    await manage(a.token, {
      ...sibling,
      repositoryId: siblingView.repositoryId,
      revision: siblingView.revision,
      action: 'grant',
      target: b.userId,
      level: 'read',
    })
    await expect(recommend(b.token)).resolves.toEqual({ items: [{ owner: org, name: 'sibling' }] })
    await op(a.token, 'revoke', b.userId)
    await expect(overview(b.token)).resolves.not.toHaveProperty('discussionSource')
    await expect(recommend(b.token)).resolves.toEqual({ items: [] })
    await expect(trending()).resolves.toEqual({ items: [] })
    await expect(feed()).resolves.toEqual({ items: [] })
    await expect(stars()).resolves.toEqual([])
    await expect(star(true)).rejects.toThrow()
    await expect(op(b.token, 'view')).rejects.toThrow()
    await op(a.token, 'team', 'root', 'write')
    await expect(choices(a.token)).resolves.toMatchObject({
      grantChoices: { members: [{ userId: b.userId }], teams: ['child'] },
    })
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
    // Cross the Firestore IN batch boundary with equal counts and timestamps.
    await ownerStar(false)
    await db.collection('repositoryStars').doc(entry.id).delete()
    const batch = db.batch()
    const starredAt = Date.now()
    const ids = Array.from({ length: 31 }, () => crypto.randomUUID()).sort()
    for (const [index, id] of ids.entries()) {
      const name = 'week' + (31 - index)
      const owner = 'personal:' + a.userId
      batch.set(db.collection('repositories').doc(owner + ':' + name), {
        owner,
        name,
        repositoryId: id,
        description: '',
      })
      batch.set(db.collection('repositoryStars').doc(a.userId + ':' + id), {
        actor: a.userId,
        repositoryId: id,
        starredAt,
      })
    }
    await batch.commit()
    await expect(workspace(a.token, { op: 'weeklyTrending' })).resolves.toEqual({
      items: ids
        .slice(0, 10)
        .map((_, index) => ({ owner: a.userId, name: 'week' + (31 - index), count: 1 })),
    })
    const personalOwner = 'personal:' + a.userId
    const candidates = db.batch()
    candidates.update(db.collection('repositories').doc(personalOwner + ':roadmap'), {
      archived: true,
    })
    for (const id of ids.slice(0, 7))
      candidates.delete(db.collection('repositoryStars').doc(a.userId + ':' + id))
    await candidates.commit()
    await ownerStar(true)
    const picks = Array.from({ length: 6 }, (_, index) => ({
      owner: a.userId,
      name: 'week' + (31 - index),
    }))
    await expect(recommend(a.token)).resolves.toEqual({ items: picks.slice(0, 5) })
    await workspace(a.token, { op: 'star', owner: a.userId, repo: 'week31', active: true })
    await expect(recommend(a.token)).resolves.toEqual({ items: picks.slice(1) })
    const tie = db.batch()
    for (const id of ids.slice(7))
      tie.delete(db.collection('repositoryStars').doc(a.userId + ':' + id))
    tie.update(db.collection('repositoryStars').doc(a.userId + ':' + ids[0]), {
      starredAt: starredAt - 1000,
    })
    await tie.commit()
    await expect(recommend(a.token)).resolves.toEqual({
      items: [{ owner: org, name: 'sibling' }, ...picks.slice(1, 5)],
    })
    await setSource(a.token, 'sibling')
    await manage(a.token, {
      ...sibling,
      action: 'transfer',
      targetKind: 'organization',
      targetOwnerId: other,
    })
    await expect(overview(a.token)).resolves.not.toHaveProperty('discussionSource')
    await manage(a.token, { ...sibling, action: 'create', description: '' })
    await expect(overview(a.token)).resolves.not.toHaveProperty('discussionSource')
  } finally {
    await db
      .collection('organizationFollows')
      .doc(b.userId + '_' + org)
      .delete()
    for (const doc of (await db.collection('discussions').where('author', '==', a.userId).get())
      .docs)
      await doc.ref.delete()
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
    for (const owner of ['organization:' + org, 'organization:' + other, 'personal:' + a.userId]) {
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
                abilities: { ...capabilities(['read']), createIssue: false },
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
