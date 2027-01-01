import { expect, test } from 'vitest'
import { exchange } from '../../src/interfaces/web/identity.server'
import { workspace } from '../../src/interfaces/web/workspace.server'
import { manage } from '../../src/interfaces/web/governance.server'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'

test('team hierarchy, scoped authority and departure', async () => {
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
  const handle = 'root' + subject.slice(0, 8)
  const run = (token: string, op: string, target = '', id = '') =>
    manage(token, { op, org, target, id, name: 'Test' })
  try {
    const team = (token: string, op: string, slug: string, parent = '', target = b.userId) =>
      manage(token, { op: 'team', action: op, org, team: slug, parent, target })

    const pins = (action: string, target?: string) =>
      workspace(a.token, { op: 'pins', expectedUser: a.userId, action, target })
    const first = '/explore?q=demo',
      second = '/notifications?filter=saved'
    await Promise.all([pins('add', first), pins('add', second)])
    const list = (await pins('list')) as { pins: Array<string> }
    expect([...list.pins].sort()).toEqual([first, second])
    await expect(pins('add', first)).resolves.toEqual(list)
    await expect(pins('up', list.pins[1])).resolves.toEqual({ pins: [...list.pins].reverse() })
    await expect(pins('down', list.pins[1])).resolves.toEqual(list)
    await expect(
      workspace(b.token, { op: 'pins', expectedUser: b.userId, action: 'list' }),
    ).resolves.toEqual({ pins: [] })
    await expect(
      workspace(b.token, { op: 'pins', expectedUser: a.userId, action: 'remove', target: first }),
    ).rejects.toThrow()
    for (const href of ['//external', '/explore?token=private', '/api/identity', '/ai'])
      await expect(pins('add', href)).rejects.toThrow()
    await expect(pins('remove', first)).resolves.toEqual({ pins: [second] })
    await expect(pins('remove', second)).resolves.toEqual({ pins: [] })
    await run(a.token, 'create')
    await manage(a.token, { op: 'create', org: other, name: 'Other' })
    await manage(a.token, { op: 'team', org: other, action: 'create', team: 'foreign' })
    await expect(team(a.token, 'create', 'orphan', 'foreign')).rejects.toThrow()
    await team(a.token, 'create', 'Root')
    await expect(team(a.token, 'create', 'root')).rejects.toThrow()
    await expect(team(a.token, 'add', 'root')).rejects.toThrow()
    await expect(team(b.token, 'list', '')).rejects.toThrow()
    const join = async () => {
      const { id } = (await run(a.token, 'invite', b.userId)) as { id: string }
      await run(b.token, 'accept', '', id)
    }
    await workspace(a.token, { op: 'claimHandle', handle })
    const profile = {
      avatar: '🌿',
      displayName: 'Alice',
      bio: 'Team',
      company: 'Lab',
      location: 'Taipei',
      website: 'https://example.org',
    }
    const update = (fields: Record<string, string>) =>
      workspace(a.token, { op: 'updatePublicProfile', profile: { ...profile, ...fields } })
    await expect(
      update({ handle: 'wrong', status: 'suspended', userId: b.userId }),
    ).resolves.toEqual(profile)
    await expect(update({ website: 'javascript:bad' })).rejects.toThrow()
    await expect(update({ bio: 'a'.repeat(161) })).rejects.toThrow()
    await expect(update({ avatar: 'invalid' })).rejects.toThrow()
    const statusFields = { statusEmoji: '🎯', statusMessage: 'Focus' }
    await expect(update({ statusMessage: 'a'.repeat(81) })).rejects.toThrow()
    await expect(update({ statusEmoji: 'invalid' })).rejects.toThrow()
    await update(statusFields)
    await expect(workspace(b.token, { op: 'owner', owner: handle })).resolves.toMatchObject({
      profile: statusFields,
    })
    await expect(update({ statusEmoji: '', statusMessage: '' })).resolves.toEqual(profile)
    const view = await workspace(b.token, { op: 'owner', owner: handle })
    expect(view).toMatchObject({
      profile,
      handle,
      isSelf: false,
      canCreateRepository: false,
      canCreateProject: false,
    })
    for (const key of ['bindings', 'providers', 'pins', 'status', 'userId'])
      expect(view).not.toHaveProperty(key)
    await expect(workspace(b.token, { op: 'home' })).resolves.not.toHaveProperty('profile', profile)
    const search = () => workspace(b.token, { op: 'directorySearch', search: 'root' })
    await expect(search()).resolves.toMatchObject({ teams: [], people: [] })
    await join()
    await expect(search()).resolves.toMatchObject({
      teams: [{ org, team: 'root' }],
      people: [handle],
    })
    await expect(
      workspace(b.token, { op: 'directorySearch', search: ' @ROOT ' }),
    ).resolves.toMatchObject({ people: [handle] })
    await expect(
      workspace(b.token, { op: 'directorySearch', search: ' '.repeat(81) }),
    ).rejects.toThrow('Invalid search')
    const extra = Array.from({ length: 25 }, () => crypto.randomUUID())
    const rows = db.collection('memberships')
    const batch = db.batch()
    for (const userId of extra)
      batch.create(rows.doc(org + '_' + userId), {
        org,
        userId,
        role: 'member',
        revision: crypto.randomUUID(),
      })
    await batch.commit()
    try {
      await expect(workspace(b.token, { op: 'owner', owner: org })).resolves.toMatchObject({
        memberCount: 27,
      })
      await expect(search()).resolves.toMatchObject({ people: [handle] })
    } finally {
      const cleanup = db.batch()
      for (const userId of extra) cleanup.delete(rows.doc(org + '_' + userId))
      await cleanup.commit()
    }
    await team(a.token, 'create', 'child', 'root')
    await expect(team(a.token, 'move', 'root', 'child')).rejects.toThrow()
    const teamView = (token: string, slug: string) =>
      workspace(token, { op: 'team', org, team: slug, action: 'view' })
    await expect(
      workspace(b.token, { op: 'team', org: other, team: 'foreign', action: 'view' }),
    ).rejects.toThrow()
    await expect(team(a.token, 'candidates', 'child')).rejects.toThrow()
    await expect(teamView(a.token, 'root')).resolves.toMatchObject({ canDelete: false })
    await expect(teamView(a.token, 'child')).resolves.toMatchObject({ canDelete: true })
    await expect(team(a.token, 'delete', 'root')).rejects.toThrow()
    await expect(team(b.token, 'promote', 'child')).rejects.toThrow()
    await team(a.token, 'add', 'child')
    await team(a.token, 'add', 'child')
    await expect(team(a.token, 'delete', 'child')).rejects.toThrow()
    await team(a.token, 'promote', 'child')
    await team(a.token, 'demote', 'child')
    await expect(team(b.token, 'add', 'child', '', a.userId)).rejects.toThrow()
    await team(a.token, 'promote', 'child')
    await expect(teamView(b.token, 'child')).resolves.toMatchObject({
      canDelete: false,
      canManage: true,
      roster: [{ roleAction: null, canDrop: false }],
    })
    await expect(team(b.token, 'drop', 'child')).rejects.toThrow()
    expect(await team(b.token, 'list', '')).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ team: 'root', role: 'inherited' }),
        expect.objectContaining({ team: 'child', role: 'maintainer' }),
      ]),
    )
    await expect(team(b.token, 'add', 'root', '', a.userId)).rejects.toThrow()
    await team(b.token, 'add', 'child', '', a.userId)
    await expect(team(b.token, 'promote', 'child', '', a.userId)).rejects.toThrow()
    await team(b.token, 'drop', 'child', '', a.userId)
    await team(a.token, 'move', 'child', '')
    const race = await Promise.allSettled([
      team(a.token, 'move', 'child', 'root'),
      team(a.token, 'move', 'root', 'child'),
    ])
    expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    await run(a.token, 'remove', b.userId)
    await expect(search()).resolves.toMatchObject({ teams: [], people: [] })
    await join()
    expect(await team(b.token, 'roster', 'child')).toEqual([])
    await expect(team(b.token, 'add', 'child')).rejects.toThrow()
    await team(a.token, 'move', 'child', '')
    await team(a.token, 'move', 'root', '')
    await team(a.token, 'delete', 'child')
    await team(a.token, 'delete', 'root')
    expect(await team(a.token, 'list', '')).toEqual([])
  } finally {
    for (const userId of [a.userId, b.userId]) {
      for (const col of ['sessions', 'identities', 'proofs', 'memberships']) {
        const docs = await db.collection(col).where('userId', '==', userId).get()
        await Promise.all(docs.docs.map((d) => d.ref.delete()))
      }
      await db.collection('accounts').doc(userId).delete()
    }
    for (const d of (await db.collection('invitations').where('org', '==', org).get()).docs)
      await d.ref.delete()
    await db.collection('handles').doc(handle).delete()
    await db.recursiveDelete(db.collection('organizations').doc(org))
    await db.recursiveDelete(db.collection('organizations').doc(other))
  }
}, 60000)
