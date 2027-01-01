import { teams } from '../../src/modules/team/server'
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
          store: positionStore(db, tx, org, teams(db, tx, org)),
          access: {
            scope: (s) => s,
            generation: (_, slug) => teams(db, tx, org).generation!(slug),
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
  const create = {
    ...base,
    action: 'create' as const,
    code: 'eng',
    jobCode: 'ENG32',
    revision: 0,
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
  await run(create)
  await expect(run(create)).resolves.toEqual({ revision: 1 })
  await expect(run({ ...create, jobCode: 'ENG31' })).rejects.toThrow('conflict')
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
  await run(assign(code === 'eng' ? 'ops' : 'eng', 'second'))
  expect(await run(list, 'member')).toMatchObject({
    rows: [
      { jobCode: 'ENG32', occupied: true },
      { jobCode: 'ENG32', occupied: true },
    ],
  })
  expect(JSON.stringify(await run(list, 'member'))).toContain('lee')
  revision = 'v2'
  expect(await run(list)).toMatchObject({ people: [{ id: 'available' }] })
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
  const fields = { jobCode: 'QA42' }
  for (const invalid of ['QA47', 'QA40', 'QA4', 'QA042', 'QA02', 'XX42'].map((jobCode) => ({
    jobCode,
  })))
    await expect(
      workspace(boss.token, command('create', 0, { ...fields, ...invalid })),
    ).rejects.toThrow()
  const create = command('create', 0, fields)
  await expect(workspace(worker.token, create)).rejects.toThrow()
  await workspace(boss.token, create)
  await expect(workspace(boss.token, list)).resolves.toMatchObject({
    owner: true,
    teams: [],
    rows: [{ code: 'QA', team: 'quality', teamValid: true }],
  })
  await workspace(boss.token, command('freeze', 1))
  await expect(
    workspace(boss.token, command('assign', 2, { user: worker.userId })),
  ).rejects.toThrow()
  await workspace(boss.token, command('resume', 2))
  await workspace(boss.token, command('assign', 3, { user: worker.userId }))
  await expect(workspace(worker.token, list)).resolves.not.toHaveProperty('bands')
  await expect(
    workspace(boss.token, command('update', 4, { ...fields, jobCode: 'QA43' })),
  ).rejects.toThrow()
  await expect(workspace(worker.token, list)).resolves.toMatchObject({
    owner: false,
    people: [],
    rows: [{ holder: worker.userId, title: '高階' }],
  })
  await expect(workspace(boss.token, command('close', 4))).rejects.toThrow()
  await workspace(boss.token, { ...reorder, revision: 2, key: crypto.randomUUID(), name: '主管' })
  await expect(
    workspace(boss.token, { ...rename, revision: 2, key: crypto.randomUUID(), active: false }),
  ).rejects.toThrow()
  await workspace(boss.token, command('end', 4, { reason: '調任' }))
  await workspace(boss.token, command('close', 5))
  await expect(workspace(worker.token, list)).resolves.toMatchObject({ rows: [] })
  await expect(
    workspace(boss.token, { ...base, action: 'history', code: 'QA' }),
  ).resolves.toMatchObject([
    { familyName: '品質工程', jobCode: 'QA42', title: '高階', reason: '調任' },
  ])
  await expect(workspace(boss.token, command('resume', 6))).rejects.toThrow()
}, 30000)
