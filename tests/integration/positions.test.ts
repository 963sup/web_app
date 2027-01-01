import { teams } from '../../src/modules/team/server'
import { workspace } from '../../src/interfaces/web/workspace.server'
import { manage } from '../../src/interfaces/web/governance.server'
import { exchange } from '../../src/interfaces/web/identity.server'
import { expect, test } from 'vitest'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'
import { positions } from '../../src/modules/workforce/application/workforce-position.commands'
import { positionStore } from '../../src/modules/workforce/adapters/workforce-position.outbound'
import type { PositionInput } from '../../src/modules/workforce/application/workforce-api.dtos'

test('primary assignment races, replay, revoked membership and history', async () => {
  expect(process.env.WEB_APP_ENV).toBe('local')
  expect(process.env.FIRESTORE_EMULATOR_HOST).toMatch(/^(localhost|127[.]0[.]0[.]1):18080$/)
  const db = connectFirebase('demo-web-app').firestore
  const org = 'org-' + crypto.randomUUID().slice(0, 8)
  let revision = 'v1'
  const run = (input: PositionInput, actor = 'boss', now = 100) =>
    db.runTransaction((tx) =>
      positions(
        {
          rights: { can: () => actor === 'boss' },
          store: positionStore(db, tx, org, teams(db, tx, org)),
          access: {
            scope: (s) => s,

            role: (s, u) => Promise.resolve(s !== org ? null : u === 'boss' ? 'owner' : 'member'),
            membership: () => Promise.resolve(revision),
            staffing: () => Promise.resolve(['lee', 'second', 'available']),
            organizations: () => Promise.resolve([]),
            teams: () => Promise.resolve([]),
            team: () => Promise.resolve(null),
          },
          eligible: () => Promise.resolve(true),
          directory: { displayUser: (id) => Promise.resolve(id) },
          audit: () => {},
          pay: () => Promise.resolve(),
        },
        actor,
        input,
        now,
      ),
    )
  const base = { op: 'positions' as const, org }
  const grid = {
    ...base,
    action: 'configureTeam' as const,
    team: '',
    code: 'HSE',
    name: '工安部',

    key: crypto.randomUUID(),
    revision: 0,
  }
  await expect(run(grid, 'member')).rejects.toThrow()
  await run(grid)
  await run(grid)
  const result = await run({ ...base, action: 'list' })
  if (!('catalog' in result)) throw Error('Expected roster')
  expect(result.catalog).toHaveLength(10)
  expect((await db.collection('workforceCatalog').where('org', '==', org).get()).size).toBe(0)
  expect(result.catalog.filter((v) => v.maxGrade === 9).map((v) => v.code)).toEqual([
    'HSE1',
    'HSE2',
    'HSE3',
    'HSE4',
    'HSE5',
    'HSE6',
    'HSE7',
    'HSE8',
    'HSE9',
  ])
  const user = crypto.randomUUID()
  const create = {
    ...base,
    user,
    team: 'eng',
    action: 'assign' as const,
    jobCode: 'ENG32',
    key: crypto.randomUUID(),
  }
  await expect(run(create, 'member')).rejects.toThrow('Denied')
  await expect(run({ ...create, org: 'outside' })).rejects.toThrow('Denied')
  await run({ ...grid, code: 'ENG', name: '工程部', key: crypto.randomUUID() })
  await run({
    ...base,
    action: 'saveEntry',
    code: 'ENG3',
    name: '工程師',
    maxGrade: 2,
    active: true,
    revision: 0,
    key: crypto.randomUUID(),
  })
  await expect(
    run({ ...grid, team: 'eng', code: 'ALT', key: crypto.randomUUID() }),
  ).rejects.toThrow()
  await expect(run({ ...grid, team: 'eng', key: crypto.randomUUID() })).rejects.toThrow()
  const candidates = ['one', 'two']
  for (const team of candidates)
    await db
      .collection('organizations')
      .doc(org)
      .collection('teams')
      .doc(team)
      .create({ team, parent: '' })
  const claims = await Promise.allSettled(
    candidates.map((team) => run({ ...grid, team, code: 'OPS', key: crypto.randomUUID() })),
  )
  expect(claims.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
  await expect(run(create)).rejects.toThrow('Direct')
  for (const team of ['eng', 'hse'])
    await db.runTransaction(async (tx) => {
      expect(await teams(db, tx, org).direct(team, user)).toBeUndefined()
      teams(db, tx, org).assign({ team, userId: user, role: 'member' })
    })
  await expect(run({ ...create, team: 'hse' })).rejects.toThrow()
  const race = await Promise.allSettled([
    run(create),
    run({ ...create, team: 'hse', jobCode: 'HSE11', key: crypto.randomUUID() }),
  ])
  expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
  const list = { ...base, action: 'list' as const }
  const view = await run(list)
  if (!('assignments' in view)) throw Error('Missing view')
  expect(view.assignments).toHaveLength(1)
  const { id, team } = view.assignments[0]
  const end = {
    ...base,
    action: 'end' as const,
    team,
    user,
    assignmentId: id,
    key: crypto.randomUUID(),
    reason: '離任',
  }
  revision = 'v2'
  await expect(run(end, 'boss', 200)).rejects.toThrow()
  revision = 'v1'
  await run(end, 'boss', 200)
  await run(end, 'boss', 200)
  await expect(run({ ...end, reason: '修改' }, 'boss', 201)).rejects.toThrow()
  await expect(run({ ...base, action: 'history', user }, 'member')).rejects.toThrow('Denied')
  expect(await run({ ...base, action: 'history', user })).toMatchObject([
    { team, start: 100, end: 200 },
  ])
  expect(await run(list)).toMatchObject({ assignments: [] })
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
  const grade = { ...command('saveEntry', 0), code: 'QA4', maxGrade: 4, name: '資深', active: true }
  const family = { ...command('configureTeam', 0), code: 'QA', team: 'quality', name: '品質' }
  await expect(workspace(worker.token, grade)).rejects.toThrow()
  await expect(workspace(worker.token, family)).rejects.toThrow()
  await expect(workspace(boss.token, grade)).rejects.toThrow()
  await workspace(boss.token, family)
  await workspace(boss.token, grade)
  for (const item of [family, grade])
    await expect(workspace(boss.token, { ...item, key: crypto.randomUUID() })).rejects.toThrow()
  const other = 'alt' + crypto.randomUUID().slice(0, 8)
  await manage(boss.token, { org: other, op: 'create', name: 'Other' })
  for (const link of [{ jobCode: 'QA41' }, { jobCode: 'QA42' }]) {
    await expect(
      workspace(boss.token, {
        ...command('create', 0),
        ...link,
        org: other,
      }),
    ).rejects.toThrow()
  }
  const db = connectFirebase('demo-web-app').firestore
  for (const item of [family, grade])
    await workspace(boss.token, {
      ...item,
      ...(item === family ? { team: '' } : {}),
      org: other,
      key: crypto.randomUUID(),
    })
  const rename = { ...family, revision: 1, key: crypto.randomUUID(), name: '品質工程' }
  const reorder = { ...grade, revision: 1, key: crypto.randomUUID(), name: '高階', maxGrade: 6 }
  for (const change of [rename, reorder]) {
    await expect(workspace(worker.token, change)).rejects.toThrow()
    await expect(workspace(boss.token, { ...change, org: other, revision: 2 })).rejects.toThrow()
    await expect(workspace(boss.token, { ...change, id: 'wrong' })).rejects.toThrow()
    await expect(workspace(boss.token, { ...change, name: ' ' })).rejects.toThrow()
    await expect(workspace(boss.token, { ...change, maxGrade: 1.5 })).rejects.toThrow()
    await expect(workspace(boss.token, change)).resolves.toEqual({ revision: 2 })
    await expect(workspace(boss.token, change)).resolves.toEqual({ revision: 2 })
    await expect(workspace(boss.token, { ...change, name: '重用' })).rejects.toThrow()
    await expect(workspace(boss.token, { ...change, key: crypto.randomUUID() })).rejects.toThrow()
  }
  const audits = (await db.collection('auditLogs').where('scope.id', '==', org).get()).docs.map(
    (doc) => doc.data(),
  )
  for (const [action, id] of [
    ['workforce.position', 'QA4'],
    ['workforce.team', 'QA'],
  ]) {
    const events = audits.filter((e) => e.action === action && e.target.revision === 2)
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({ target: { id, revision: 2 } })
  }
  await expect(workspace(boss.token, list)).resolves.toMatchObject({
    catalog: expect.arrayContaining([
      expect.objectContaining({ code: 'QA', name: '品質工程', revision: 2 }),
      expect.objectContaining({ code: 'QA4', name: '高階', maxGrade: 6, revision: 2 }),
    ]),
  })
  const concurrent = { ...reorder, org: other }
  const race = await Promise.allSettled(
    ['甲', '乙'].map((name) =>
      workspace(boss.token, { ...concurrent, name, key: crypto.randomUUID() }),
    ),
  )
  expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
  await expect(workspace(boss.token, { ...list, org: other })).resolves.toMatchObject({
    catalog: expect.arrayContaining([
      expect.objectContaining({ code: 'QA', revision: 1 }),
      expect.objectContaining({ code: 'QA4', revision: 2 }),
    ]),
  })
  await expect(
    manage(boss.token, { op: 'team', org, team: 'quality', action: 'delete' }),
  ).rejects.toThrow()
  await expect(
    workspace(boss.token, { ...family, org: other, key: crypto.randomUUID(), code: 'ABC' }),
  ).rejects.toThrow()
  const user = worker.userId,
    team = 'quality'
  const assign = {
    ...base,
    user,
    team,
    action: 'assign',
    jobCode: 'QA42',
    key: crypto.randomUUID(),
  }
  const member = { org, op: 'team', team, target: user }
  await manage(boss.token, { ...member, action: 'create', team: 'child', parent: team })
  await manage(boss.token, { ...member, action: 'add', team: 'child' })
  await expect(workspace(boss.token, assign)).rejects.toThrow()
  await manage(boss.token, { ...member, action: 'add' })
  await expect(workspace(worker.token, assign)).rejects.toThrow()
  for (const jobCode of ['QA47', 'QA40', 'QA4', 'QA042', 'QA02', 'XX42'])
    await expect(workspace(boss.token, { ...assign, jobCode })).rejects.toThrow()
  await workspace(boss.token, assign)
  await workspace(boss.token, assign)
  const result = (await workspace(worker.token, list)) as { assignments: Array<{ id: string }> }
  expect(result).toMatchObject({
    canManage: false,

    assignments: [{ user, team, title: '高階', jobCode: 'QA42' }],
  })
  expect(result).not.toHaveProperty('previousRates')
  expect(result).not.toHaveProperty('quotes')
  const assignmentId = result.assignments[0].id
  const drop = { ...member, action: 'drop' }
  await expect(manage(boss.token, drop)).rejects.toThrow()
  await expect(manage(boss.token, { op: 'remove', org, target: user })).rejects.toThrow()
  await manage(boss.token, { ...drop, team: 'child' })
  await expect(
    workspace(boss.token, { ...reorder, revision: 2, key: crypto.randomUUID(), maxGrade: 1 }),
  ).rejects.toThrow()
  const end = {
    ...base,
    user,
    team,
    action: 'end',
    key: crypto.randomUUID(),
    assignmentId,
    reason: '調任',
  }
  await expect(workspace(boss.token, { ...end, assignmentId: 'stale' })).rejects.toThrow()
  await workspace(boss.token, end)
  await manage(boss.token, drop)
  await manage(boss.token, { ...member, action: 'add' })
  await expect(workspace(worker.token, list)).resolves.toMatchObject({ assignments: [] })
  await expect(workspace(boss.token, { ...base, action: 'history', user })).resolves.toMatchObject([
    { familyName: '品質工程', jobCode: 'QA42', title: '高階', reason: '調任' },
  ])
  await expect(workspace(boss.token, command('create', 0, { jobCode: 'QA42' }))).rejects.toThrow()
}, 30000)
