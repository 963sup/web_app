import { expect, test } from 'vitest'
import { exchange } from '../../src/interfaces/web/identity.server'
import { manage } from '../../src/interfaces/web/governance.server'
import { workspace } from '../../src/interfaces/web/workspace.server'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'

test('enterprise isolation, approval, teams, withdrawal and re-affiliation', async () => {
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
  const c = await exchange('register', proof(crypto.randomUUID()), null)
  const org = 'o' + subject.slice(0, 12)
  const other = org + 'x'

  async function join() {
    const { id } = (await manage(b.token, { op: 'invite', org: other, target: c.userId })) as {
      id: string
    }
    await manage(c.token, { op: 'accept', org: other, id })
  }
  const group = 'g' + org
  const foreign = org + 'z'
  const second = group + 'z'
  const isolated = (action: string, id = '') =>
    manage(c.token, {
      op: 'enterprise',
      enterprise: second,
      action,
      org: foreign,
      id,
      name: 'Other group',
      team: 'ops',
      target: c.userId,
    })
  const ent = (token: string, action: string, scope = org, id = '', target = b.userId) =>
    manage(token, {
      op: 'enterprise',
      enterprise: group,
      action,
      org: scope,
      id,
      target,
      team: 'ops',
      name: 'Group',
    })
  const repo = async (token: string, action: string, target = '', level = 'read') =>
    manage(token, {
      op: 'repository',
      ...(['grant', 'team', 'enterpriseTeam', 'unenterprise', 'unteam', 'revoke'].includes(action)
        ? await (async () => {
            const v = (await manage(token, {
              op: 'repository',
              action: 'view',
              kind: 'organization',
              ownerId: org,
              name: 'plan',
            })) as { repositoryId: string; revision: number }
            return { repositoryId: v.repositoryId, revision: v.revision }
          })()
        : {}),
      action,
      kind: 'organization',
      ownerId: org,
      name: 'plan',
      target,
      level,
    })
  async function link(token: string, scope: string) {
    const request = (await ent(token, 'request', scope)) as { id: string }
    await ent(a.token, 'approve', scope, request.id)
    return request.id
  }
  try {
    await manage(a.token, { op: 'create', org, name: 'A' })
    await manage(b.token, { op: 'create', org: other, name: 'B' })
    await ent(a.token, 'create')
    await expect(ent(a.token, 'affiliationCandidates')).resolves.toEqual([org])
    await manage(c.token, { op: 'create', org: foreign, name: 'C' })
    await isolated('create')
    const request = (await isolated('request')) as { id: string }
    await isolated('approve', request.id)
    await isolated('createTeam')
    await isolated('add')
    await expect(ent(c.token, 'request', foreign)).rejects.toThrow()
    await expect(ent(c.token, 'details')).rejects.toThrow()
    await repo(a.token, 'create')
    await expect(repo(a.token, 'visibility', 'internal')).rejects.toThrow()
    await expect(ent(a.token, 'request', other)).rejects.toThrow()
    const first = await link(a.token, org)
    await repo(a.token, 'visibility', 'internal')
    const pending = (await ent(b.token, 'request', other)) as { id: string }
    const details = (token: string) =>
      workspace(token, { op: 'enterprise', action: 'details', enterprise: group })
    await expect(details(a.token)).resolves.toMatchObject({
      links: expect.arrayContaining([
        expect.objectContaining({ org: other, canApprove: true, canDetach: true }),
      ]),
    })
    await expect(details(b.token)).resolves.toMatchObject({ internalRepos: [], owners: [] })
    await expect(details(c.token)).rejects.toThrow('Denied')
    await expect(ent(b.token, 'approve', other, pending.id)).rejects.toThrow()
    await expect(repo(b.token, 'view')).rejects.toThrow()
    const retries = await Promise.allSettled([
      ent(a.token, 'approve', other, pending.id),
      ent(a.token, 'approve', other, pending.id),
    ])
    expect(retries.filter((x) => x.status === 'fulfilled')).toHaveLength(1)
    await expect(repo(c.token, 'view')).rejects.toThrow()
    const visible = {
      internalRepos: [{ owner: org, name: 'plan' }],
      owners: [],
      links: expect.arrayContaining([
        { org, active: true, id: null, canApprove: false, canDetach: false },
      ]),
    }
    await expect(details(b.token)).resolves.toMatchObject(visible)
    await expect(details(b.token)).resolves.toMatchObject({
      links: expect.arrayContaining([
        expect.objectContaining({ org: other, canDetach: true, canApprove: false }),
      ]),
    })
    const policy = (allowInternalRepositories: boolean) =>
      manage(a.token, {
        op: 'enterprise',
        action: 'policy',
        enterprise: group,
        allowInternalRepositories,
      })
    await policy(false)
    await expect(details(b.token)).resolves.toMatchObject({
      internalRepos: [],
      policy: { allowInternalRepositories: false },
    })
    await policy(true)
    await expect(details(b.token)).resolves.toMatchObject(visible)
    await repo(a.token, 'grant', c.userId)
    expect(await repo(c.token, 'view')).toMatchObject({
      relationship: 'outside',
      permission: 'read',
    })
    const outsidePolicy = (allowOutsideCollaborators: boolean) =>
      manage(a.token, {
        op: 'enterprise',
        action: 'policy',
        enterprise: group,
        allowOutsideCollaborators,
      })
    await outsidePolicy(false)
    await expect(repo(c.token, 'view')).rejects.toThrow('Denied')
    await expect(repo(c.token, 'list')).resolves.toEqual([])
    await expect(repo(c.token, 'shared')).resolves.toEqual([])
    await expect(repo(b.token, 'view')).resolves.toMatchObject({ relationship: 'internal' })
    await outsidePolicy(true)
    await repo(a.token, 'revoke', c.userId)
    await expect(repo(c.token, 'view')).rejects.toThrow()
    await expect(
      manage(a.token, { op: 'enterprise', action: 'request', enterprise: group, org }),
    ).rejects.toThrow()
    expect(await repo(b.token, 'view')).toMatchObject({
      permission: 'read',
      relationship: 'internal',
    })
    expect(await repo(b.token, 'list')).toHaveLength(1)
    await expect(repo(b.token, 'edit')).rejects.toThrow()
    await expect(repo(b.token, 'visibility', 'private')).rejects.toThrow()
    await expect(ent(b.token, 'createTeam')).rejects.toThrow()
    await ent(a.token, 'createTeam')
    await expect(repo(a.token, 'grantChoices')).resolves.toMatchObject({ enterpriseTeams: ['ops'] })
    await expect(repo(b.token, 'grantChoices')).rejects.toThrow('Denied')
    await expect(ent(a.token, 'teamCandidates', other)).resolves.toEqual([
      { user: b.userId, label: b.userId },
    ])
    await expect(ent(b.token, 'teamCandidates', other)).rejects.toThrow('Denied')
    await expect(ent(a.token, 'teamCandidates', foreign)).rejects.toThrow('Denied')
    await ent(a.token, 'add', other)
    await expect(ent(a.token, 'teamCandidates', other)).resolves.toEqual([])
    await repo(a.token, 'enterpriseTeam', 'ops', 'write')
    await repo(a.token, 'visibility', 'private')
    expect(await repo(b.token, 'view')).toMatchObject({ permission: 'write' })
    await expect(repo(c.token, 'view')).rejects.toThrow()
    await join()
    await ent(a.token, 'add', other, '', c.userId)
    expect(await repo(c.token, 'view')).toMatchObject({ permission: 'write' })
    await manage(b.token, { op: 'remove', org: other, target: c.userId })
    await join()
    await expect(repo(c.token, 'view')).rejects.toThrow()
    expect(await ent(a.token, 'roster')).toHaveLength(1)
    await repo(a.token, 'unenterprise', 'ops')
    await expect(repo(b.token, 'view')).rejects.toThrow()
    await repo(a.token, 'enterpriseTeam', 'ops', 'write')
    await ent(a.token, 'drop', other)
    await expect(repo(b.token, 'view')).rejects.toThrow()
    await ent(a.token, 'add', other)
    await ent(b.token, 'detach', other, pending.id)
    await expect(repo(b.token, 'view')).rejects.toThrow()
    await link(b.token, other)
    await expect(repo(b.token, 'view')).rejects.toThrow()
    await ent(a.token, 'add', other)
    await repo(a.token, 'visibility', 'internal')
    const stored = db.collection('repositories').doc('organization:' + org + ':plan')
    const before = (await stored.get()).get('repositoryId')
    await ent(a.token, 'detach', org, first)
    await expect(ent(a.token, 'detach', org, first)).rejects.toThrow()
    const after = await stored.get()
    expect(after.get('repositoryId')).toBe(before)
    expect(after.get('internal')).toBeUndefined()
    expect(
      (
        await db
          .collection('repositoryGrants')
          .where('owner', '==', 'organization:' + org)
          .get()
      ).empty,
    ).toBe(true)
    await expect(repo(a.token, 'view')).resolves.toMatchObject({
      permission: 'admin',
      visibility: 'private',
      affiliated: false,
    })
    await expect(repo(b.token, 'view')).rejects.toThrow('Denied')
    await expect(details(b.token)).resolves.toMatchObject({ internalRepos: [] })
    const move = (await manage(a.token, {
      op: 'enterprise',
      action: 'request',
      enterprise: second,
      org,
    })) as { id: string }
    await manage(c.token, {
      op: 'enterprise',
      action: 'approve',
      enterprise: second,
      org,
      id: move.id,
    })
    await expect(repo(c.token, 'view')).rejects.toThrow('Denied')
    await repo(a.token, 'visibility', 'internal')
    await expect(repo(c.token, 'view')).resolves.toMatchObject({ permission: 'read' })
    await expect(repo(b.token, 'view')).rejects.toThrow('Denied')
    await expect(ent(a.token, 'detach', org, first)).rejects.toThrow()
    await manage(c.token, {
      op: 'enterprise',
      action: 'detach',
      enterprise: second,
      org,
      id: move.id,
    })
    await expect(repo(c.token, 'view')).rejects.toThrow('Denied')
    await link(a.token, org)
    await expect(details(b.token)).resolves.toMatchObject({ internalRepos: [] })
    await expect(repo(b.token, 'view')).rejects.toThrow()
    expect(await repo(b.token, 'list')).toEqual([])
    await expect(ent(a.token, 'removeOwner', org, '', a.userId)).rejects.toThrow('Last owner')
    await ent(a.token, 'addOwner', org, '', b.userId)
    await expect(ent(a.token, 'addOwner', org, '', b.userId)).rejects.toThrow('Already owner')
    await expect(
      workspace(b.token, { op: 'audit', scopeKind: 'enterprise', scopeId: group }),
    ).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ action: 'enterprise.owner-added', outcome: 'allowed' }),
      ]),
    )
    await expect(
      workspace(c.token, { op: 'audit', scopeKind: 'enterprise', scopeId: group }),
    ).rejects.toThrow('Denied')
    await expect(
      workspace(a.token, { op: 'audit', scopeKind: 'organization', scopeId: org }),
    ).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ action: 'organization.create', outcome: 'allowed' }),
      ]),
    )
    await expect(
      workspace(c.token, { op: 'audit', scopeKind: 'organization', scopeId: org }),
    ).rejects.toThrow('Denied')
    await ent(b.token, 'removeOwner', org, '', a.userId)
    await expect(ent(a.token, 'createTeam')).rejects.toThrow('Denied')
    await expect(ent(b.token, 'removeOwner', org, '', b.userId)).rejects.toThrow('Last owner')
  } finally {
    for (const scope of [org, other, foreign]) {
      await db.collection('affiliations').doc(scope).delete()
      await db.collection('organizations').doc(scope).delete()
    }
    await db.recursiveDelete(db.collection('enterprises').doc(second))
    await db.recursiveDelete(db.collection('enterprises').doc(group))
    for (const col of ['repositories', 'repositoryGrants']) {
      for (const d of (
        await db
          .collection(col)
          .where('owner', '==', 'organization:' + org)
          .get()
      ).docs)
        await d.ref.delete()
    }
    await db
      .collection('invitations')
      .doc(other + '_' + c.userId)
      .delete()
    for (const userId of [a.userId, b.userId, c.userId]) {
      for (const col of ['sessions', 'identities', 'proofs', 'memberships']) {
        const docs = await db.collection(col).where('userId', '==', userId).get()
        await Promise.all(docs.docs.map((d) => d.ref.delete()))
      }
      await db.collection('accounts').doc(userId).delete()
    }
  }
}, 60000)
