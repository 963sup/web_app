import { workspace } from '../../src/interfaces/web/workspace.server'
import { manage } from '../../src/interfaces/web/governance.server'
import { exchange } from '../../src/interfaces/web/identity.server'
import { expect, test } from 'vitest'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'
import { positions } from '../../src/modules/workforce/application/workforce-position.commands'
import { positionStore } from '../../src/modules/workforce/adapters/workforce-position.outbound'
import type { PositionInput } from '../../src/modules/workforce/application/workforce-api.dtos'

test('position races, replay, revoked membership and history', async () => {
  expect(process.env.WEB_APP_ENV).toBe('local')
  expect(process.env.FIRESTORE_EMULATOR_HOST).toMatch(/^(localhost|127[.]0[.]0[.]1):18080$/)
  const db = connectFirebase('demo-web-app').firestore
  const org = 'org-' + crypto.randomUUID().slice(0, 8)
  let revision = 'v1'
  const run = (input: PositionInput, actor = 'boss', now = 100) =>
    db.runTransaction((tx) =>
      positions(
        {
          store: positionStore(db, tx, org),
          access: {
            scope: (s) => s,
            role: (s, u) => Promise.resolve(s !== org ? null : u === 'boss' ? 'owner' : 'member'),
            membership: () => Promise.resolve(revision),
            organizations: () => Promise.resolve([]),
            teams: () => Promise.resolve([]),
            team: () => Promise.resolve(null),
          },
          eligible: () => Promise.resolve(true),
          directory: { displayUser: (id) => Promise.resolve(id) },
          audit: () => {},
        },
        actor,
        input,
        now,
      ),
    )
  const base = { op: 'positions' as const, org }
  const create = {
    ...base,
    action: 'create' as const,
    code: 'eng',
    team: '',
    title: '工程師',
    revision: 0,
    key: crypto.randomUUID(),
  }
  await expect(run(create, 'member')).rejects.toThrow('Denied')
  await expect(run({ ...create, org: 'outside' })).rejects.toThrow('Denied')
  await run(create)
  await expect(run(create)).resolves.toEqual({ revision: 1 })
  await expect(run({ ...create, title: '不同' })).rejects.toThrow('conflict')
  await run({ ...create, code: 'ops', key: crypto.randomUUID() })
  const assign = (code: string, user: string) => ({
    ...base,
    action: 'assign' as const,
    user,
    code,
    revision: 1,
    key: crypto.randomUUID(),
  })
  const race = await Promise.allSettled([run(assign('eng', 'lee')), run(assign('ops', 'lee'))])
  expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
  const code = race[0].status === 'fulfilled' ? 'eng' : 'ops'
  await expect(run(assign(code, 'other'))).rejects.toThrow()
  const list = { ...base, action: 'list' as const }
  expect(JSON.stringify(await run(list, 'member'))).toContain('lee')
  revision = 'v2'
  expect(JSON.stringify(await run(list, 'member'))).not.toContain('lee')
  const history = { ...base, action: 'history' as const, code }
  await expect(run(history, 'member')).rejects.toThrow('Denied')
  await run(
    { ...base, action: 'end', code, revision: 2, key: crypto.randomUUID(), reason: '離組' },
    'boss',
    200,
  )
  expect(await run(history)).toMatchObject([{ start: 100, end: 200, reason: '離組' }])
  const again = (user: string) => run({ ...assign(code, user), revision: 3 }, 'boss', 201)
  const same = await Promise.allSettled([again('lee'), again('other')])
  expect(same.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
}, 30000)

test('verified workspace composes organization, team, member visibility and position lifecycle', async () => {
  expect(process.env.WEB_APP_ENV).toBe('local')
  expect(process.env.FIRESTORE_EMULATOR_HOST).toBe('127.0.0.1:18080')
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
  const boss = await register(),
    worker = await register()
  const org = 'pos' + crypto.randomUUID().slice(0, 8)
  await manage(boss.token, { org, op: 'create', name: 'Studio' })
  const base = { org, op: 'positions' }
  const list = { ...base, action: 'list' }
  await expect(workspace(worker.token, list)).rejects.toThrow()
  const invite = (await manage(boss.token, { org, op: 'invite', target: worker.userId })) as {
    id: string
  }
  await manage(worker.token, { org, op: 'accept', id: invite.id })
  await manage(boss.token, {
    org,
    op: 'team',
    action: 'create',
    team: 'quality',
    parent: '',
    target: worker.userId,
  })
  const command = (action: string, revision: number, fields: Record<string, string> = {}) => ({
    ...base,
    code: 'QA',
    key: crypto.randomUUID(),
    action,
    revision,
    ...fields,
  })
  const grade = { ...base, action: 'createGrade', code: 'G4', name: '資深', rank: 4 }
  const family = { ...base, action: 'createFamily', code: 'QA', name: '品質' }
  await expect(workspace(worker.token, grade)).rejects.toThrow()
  await expect(workspace(worker.token, family)).rejects.toThrow()
  await expect(workspace(boss.token, { ...grade, rank: 0 })).rejects.toThrow()
  const { id: jobGradeId } = (await workspace(boss.token, grade)) as { id: string }
  const { id: familyId } = (await workspace(boss.token, family)) as { id: string }
  await expect(workspace(boss.token, grade)).rejects.toThrow()
  await expect(workspace(boss.token, family)).rejects.toThrow()
  const other = 'alt' + crypto.randomUUID().slice(0, 8)
  await manage(boss.token, { org: other, op: 'create', name: 'Other' })
  for (const link of [{ familyId }, { jobGradeId }]) {
    await expect(
      workspace(boss.token, {
        ...command('create', 0, { title: '外部', team: '' }),
        ...link,
        org: other,
      }),
    ).rejects.toThrow()
  }
  const db = connectFirebase('demo-web-app').firestore
  const legacy = {
    organizationId: other,
    id: crypto.randomUUID(),
    name: '舊職等',
    code: 'L1',
    rank: 1,
    description: '',
    archived: false,
  }
  await db
    .collection('operationsJobGrades')
    .doc(other + ':L1')
    .create(legacy)
  await expect(workspace(boss.token, { ...list, org: other })).resolves.toMatchObject({
    grades: [{ id: legacy.id, code: 'L1' }],
  })
  await workspace(boss.token, {
    ...command('create', 0, { title: '既有職等', team: '', jobGradeId: legacy.id }),
    org: other,
  })
  const rename = {
    ...base,
    action: 'updateFamily',
    id: familyId,
    code: 'QA',
    revision: 1,
    key: crypto.randomUUID(),
    name: '品質工程',
  }
  const reorder = {
    ...base,
    action: 'updateGrade',
    id: jobGradeId,
    code: 'G4',
    revision: 1,
    key: crypto.randomUUID(),
    name: '高階',
    rank: 6,
  }
  for (const change of [rename, reorder]) {
    await expect(workspace(worker.token, change)).rejects.toThrow()
    await expect(workspace(boss.token, { ...change, org: other })).rejects.toThrow()
    await expect(workspace(boss.token, { ...change, id: 'wrong' })).rejects.toThrow()
    await expect(workspace(boss.token, { ...change, name: ' ' })).rejects.toThrow()
    if ('rank' in change)
      await expect(workspace(boss.token, { ...change, rank: 1.5 })).rejects.toThrow()
    await expect(workspace(boss.token, change)).resolves.toEqual({ revision: 2 })
    await expect(workspace(boss.token, change)).resolves.toEqual({ revision: 2 })
    await expect(workspace(boss.token, { ...change, name: '重用' })).rejects.toThrow()
    await expect(workspace(boss.token, { ...change, key: crypto.randomUUID() })).rejects.toThrow()
  }
  const audits = (await db.collection('auditLogs').where('scope.id', '==', org).get()).docs.map(
    (doc) => doc.data(),
  )
  for (const [action, id] of [
    ['workforce.update-grade', jobGradeId],
    ['workforce.update-family', familyId],
  ]) {
    const events = audits.filter((event) => event.action === action)
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({ target: { id, revision: 2 } })
  }
  await expect(workspace(boss.token, list)).resolves.toMatchObject({
    grades: [{ id: jobGradeId, code: 'G4', name: '高階', rank: 6, revision: 2 }],
    families: [{ id: familyId, name: '品質工程', revision: 2 }],
  })
  const legacyChange = { ...reorder, org: other, code: 'L1', id: legacy.id }
  const race = await Promise.allSettled(
    ['甲', '乙'].map((name) =>
      workspace(boss.token, { ...legacyChange, name, key: crypto.randomUUID() }),
    ),
  )
  expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
  await expect(workspace(boss.token, { ...list, org: other })).resolves.toMatchObject({
    grades: [{ id: legacy.id, revision: 2 }],
  })
  const fields = { team: 'quality', title: '品管', familyId, jobGradeId }
  for (const invalid of [{ familyId: 'unknown' }, { jobGradeId: 'unknown' }])
    await expect(
      workspace(boss.token, command('create', 0, { ...fields, ...invalid })),
    ).rejects.toThrow()
  const create = command('create', 0, fields)
  await expect(workspace(worker.token, create)).rejects.toThrow()
  await workspace(boss.token, create)
  await expect(workspace(boss.token, list)).resolves.toMatchObject({
    owner: true,
    teams: ['quality'],
    rows: [{ code: 'QA', teamValid: true }],
  })
  await workspace(boss.token, command('freeze', 1))
  await expect(
    workspace(boss.token, command('assign', 2, { user: worker.userId })),
  ).rejects.toThrow()
  await workspace(boss.token, command('resume', 2))
  await workspace(boss.token, command('assign', 3, { user: worker.userId }))
  await expect(workspace(worker.token, list)).resolves.not.toHaveProperty('bands')
  await expect(
    workspace(boss.token, command('update', 4, { ...fields, jobGradeId: '' })),
  ).rejects.toThrow()
  await expect(workspace(worker.token, list)).resolves.toMatchObject({
    owner: false,
    people: [],
    rows: [{ holder: worker.userId, title: '品管' }],
  })
  await expect(workspace(boss.token, command('close', 4))).rejects.toThrow()
  await workspace(boss.token, command('update', 4, { ...fields, title: '品管主管' }))
  await workspace(boss.token, command('end', 5, { reason: '調任' }))
  await workspace(boss.token, command('close', 6))
  await expect(workspace(worker.token, list)).resolves.toMatchObject({ rows: [] })
  await expect(
    workspace(boss.token, { ...base, action: 'history', code: 'QA' }),
  ).resolves.toMatchObject([{ familyId, jobGradeId, title: '品管', reason: '調任' }])
  await expect(workspace(boss.token, command('resume', 7))).rejects.toThrow()
}, 30000)
