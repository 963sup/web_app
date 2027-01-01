import { expect, test } from 'vitest'
import {
  accessibleRepositories,
  workflowApproval,
} from '../../src/modules/collaboration/application/collaboration-repository.queries'
import { repositoryName } from '../../src/modules/collaboration/domain/collaboration-repository-name.value-objects'
import {
  archiveRepository,
  assertNotArchived,
  capabilities,
  createRepository,
  edit,
  permission,
  unarchiveRepository,
} from '../../src/modules/collaboration/domain/collaboration-repository.aggregates'
import type {
  Grant,
  Repository,
} from '../../src/modules/collaboration/domain/collaboration-repository.aggregates'
import { repository } from '../../src/modules/collaboration/application/collaboration-repository.commands'
import type { Catalog } from '../../src/modules/collaboration/domain/collaboration-repository.repositories'
import { encodeSubject } from '../../src/modules/collaboration/domain/collaboration-grant-subject.value-objects'
import { visibility } from '../../src/modules/collaboration/domain/collaboration-visibility.value-objects'
import type { EnterpriseScope } from '../../src/modules/enterprise/ports/enterprise-scope.ports'

test('owner namespace normalizes names and rejects path ambiguity', () => {
  expect(repositoryName('Plan_1.X')).toBe('plan_1.x')
  for (const bad of ['', '..', '.', 'a/b', 'a b', 'x'.repeat(101)])
    expect(() => repositoryName(bad)).toThrow()
})
test('private by default, independent paths and no implicit administrator', () => {
  expect(permission(false, [])).toBeNull()
  expect(permission(true, [])).toBe('admin')
  expect(permission(false, ['read', 'write'])).toBe('write')
  expect(permission(false, ['write', 'read'])).toBe('write')
  expect(permission(false, ['read'])).toBe('read')
})

function makeCatalog(initialRepos: Array<Repository>, initialGrants: Array<Grant> = []) {
  const repos = new Map(initialRepos.map((r) => [`${r.owner}/${r.name}`, r]))
  const grants = new Map(initialGrants.map((g) => [`${g.owner}/${g.name}:${g.subject}`, g]))
  const store: Catalog = {
    load: (owner, name) => Promise.resolve(repos.get(`${owner}/${name}`)),
    internal: (link) =>
      Promise.resolve(
        [...repos.values()].filter(
          (r) => r.visibility.kind === 'internal' && r.visibility.affiliationId === link,
        ),
      ),
    owned: (owner) => Promise.resolve([...repos.values()].filter((r) => r.owner === owner)),
    save: (record) => {
      repos.set(`${record.owner}/${record.name}`, record)
    },
    delete: (owner, name) => {
      repos.delete(`${owner}/${name}`)
    },
    matching: (owner, name, subjects) =>
      Promise.resolve(
        [...grants.values()].filter(
          (g) => g.owner === owner && g.name === name && subjects.includes(g.subject),
        ),
      ),
    grants: (owner, name) =>
      Promise.resolve([...grants.values()].filter((g) => g.owner === owner && g.name === name)),
    assigned: (subject, owner) =>
      Promise.resolve(
        [...grants.values()].filter((g) => g.subject === subject && (!owner || g.owner === owner)),
      ),
    grant: (g) => {
      grants.set(`${g.owner}/${g.name}:${g.subject}`, g)
    },
    revoke: (owner, name, subject) => {
      grants.delete(`${owner}/${name}:${subject}`)
    },
  }
  return { store, repos, grants }
}

test('archived repository rejects mutations until explicitly unarchived', () => {
  const active = createRepository(
    'organization:acme',
    repositoryName('app'),
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  )
  const archived = archiveRepository(active)
  expect(archived.archived).toBe(true)
  expect(() => assertNotArchived(archived)).toThrow('Repository archived')
  expect(() => edit(archived, true, 'next')).toThrow('Repository archived')
  expect(unarchiveRepository(archived).archived).toBe(false)
})

test('enterprise policy caps org base permission and blocks internal repos and outside grants', async () => {
  const member = '11111111-1111-4111-8111-111111111111'
  const owner = '22222222-2222-4222-8222-222222222222'
  const outsider = '33333333-3333-4333-8333-333333333333'
  const affId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
  const repo = {
    ...createRepository(
      'organization:acme',
      repositoryName('core'),
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    ),
    visibility: visibility(affId),
  }
  const { store } = makeCatalog([repo])
  const access = {
    scope: (id: string) => id,
    organizations: () => Promise.resolve(['acme']),
    role: (_org: string, user: string) =>
      Promise.resolve(
        user === owner ? ('owner' as const) : user === member ? ('member' as const) : null,
      ),
    membership: () => Promise.resolve('m1'),
    team: () => Promise.resolve(null),
    teams: () => Promise.resolve([]),
    basePermission: () => Promise.resolve('write' as const),
  }
  const enterprise: EnterpriseScope = {
    peers: () => Promise.resolve([]),
    resolve: () =>
      Promise.resolve({
        link: affId,
        member: true,
        teams: [],
        policy: {
          allowInternalRepositories: false,
          allowOutsideCollaborators: false,
          maxBasePermission: 'read',
        },
      }),
    team: () => Promise.resolve(null),
  }

  const approve = workflowApproval(store, access, enterprise, () => Promise.resolve(true), {
    kind: 'organization',
    ownerId: 'acme',
    name: 'core',
    repository: repo.repositoryId,
  })
  const scope = 'organization:acme:0:' + affId
  await expect(approve(owner, 'organization:acme:0')).resolves.toBeNull()
  await expect(approve(owner, 'organization:acme:0:' + crypto.randomUUID())).resolves.toBeNull()
  const peerAccess = { ...access, organizations: () => Promise.resolve(['other']) }
  const peer = {
    ...enterprise,
    peers: () => Promise.resolve(['other', 'acme']),
    resolve: () => Promise.resolve({ link: affId, member: true, teams: ['ops'] }),
  }
  const accessible = accessibleRepositories(store, peerAccess, outsider, peer)
  await expect(accessible()).resolves.toMatchObject([{ permission: 'read', owner: repo.owner }])
  const subject = encodeSubject({ kind: 'enterprise', affiliation: affId, team: 'ops' })
  store.grant({ owner: repo.owner, name: repo.name, subject, level: 'write' })
  await expect(accessible()).resolves.toMatchObject([{ permission: 'write' }])
  await expect(
    accessibleRepositories(store, peerAccess, outsider, {
      ...peer,
      resolve: () => Promise.resolve(null),
    })(),
  ).resolves.toEqual([])
  store.revoke(repo.owner, repo.name, subject)
  await expect(approve(member, scope)).resolves.toBeNull()
  await expect(approve(owner, 'organization:acme:1')).resolves.toBeNull()
  const delegated = await approve(owner, scope)
  if (!delegated) throw Error('Missing delegation')
  await expect(delegated('organization', 'acme', 'core')).resolves.toMatchObject({
    permission: 'triage',
    abilities: {
      admin: false,
      maintain: false,
      write: false,
      moderate: false,
      editIssue: false,
      createIssue: true,
      triage: true,
    },
  })
  await expect(delegated('organization', 'acme', 'other')).rejects.toThrow('Denied')
  await expect(delegated('organization', 'other', 'core')).rejects.toThrow('Denied')
  const memberView = await repository(
    store,
    access,
    member,
    { kind: 'organization', ownerId: 'acme', name: 'core', action: 'view' },
    () => Promise.resolve(true),
    enterprise,
  )
  expect(memberView).toMatchObject({ permission: 'read', allowInternalRepositories: false })

  await expect(
    repository(
      store,
      access,
      owner,
      {
        kind: 'organization',
        ownerId: 'acme',
        name: 'core',
        action: 'visibility',
        target: 'internal',
      },
      () => Promise.resolve(true),
      enterprise,
    ),
  ).rejects.toThrow('Denied')

  await expect(
    repository(
      store,
      access,
      owner,
      {
        kind: 'organization',
        ownerId: 'acme',
        name: 'core',
        action: 'grant',
        target: outsider,
        level: 'read',
      },
      () => Promise.resolve(true),
      enterprise,
    ),
  ).rejects.toThrow('Denied')
})

test('ownership transfer preserves repositoryId, downgrades internal visibility across affiliations, and drops incompatible grants', async () => {
  const admin = '11111111-1111-4111-8111-111111111111'
  const outsider = '22222222-2222-4222-8222-222222222222'
  const member = '33333333-3333-4333-8333-333333333333'
  const affSrc = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
  const affDst = 'ffffffff-ffff-4fff-8fff-ffffffffffff'
  const repoId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
  const sourceRepo = {
    ...createRepository('organization:src', repositoryName('svc'), repoId),
    visibility: visibility(affSrc),
  }
  const teamSubject = encodeSubject({ kind: 'team', org: 'src', team: 'eng' })
  const entSubject = encodeSubject({ kind: 'enterprise', affiliation: affSrc, team: 'sec' })
  const outsideSubject = encodeSubject({ kind: 'user', account: outsider })
  const memberSubject = encodeSubject({ kind: 'user', account: member })
  const { store, repos, grants } = makeCatalog(
    [sourceRepo],
    [
      { owner: 'organization:src', name: 'svc', subject: teamSubject, level: 'write' },
      { owner: 'organization:src', name: 'svc', subject: entSubject, level: 'read' },
      { owner: 'organization:src', name: 'svc', subject: outsideSubject, level: 'read' },
      { owner: 'organization:src', name: 'svc', subject: memberSubject, level: 'write' },
    ],
  )
  const access = {
    scope: (id: string) => id,
    organizations: () => Promise.resolve(['src', 'dst']),
    role: (org: string, user: string) => {
      if (user === admin) return Promise.resolve('owner' as const)
      if (org === 'dst' && user === member) return Promise.resolve('member' as const)
      return Promise.resolve(null)
    },
    membership: () => Promise.resolve('m1'),
    team: () => Promise.resolve(null),
    teams: () => Promise.resolve([]),
  }
  const enterprise: EnterpriseScope = {
    peers: () => Promise.resolve([]),
    resolve: (org) =>
      Promise.resolve({
        link: org === 'src' ? affSrc : affDst,
        member: true,
        teams: [],
        policy: {
          allowInternalRepositories: true,
          allowOutsideCollaborators: false,
          maxBasePermission: 'write',
        },
      }),
    team: () => Promise.resolve(null),
  }

  const moved = await repository(
    store,
    access,
    admin,
    {
      kind: 'organization',
      ownerId: 'src',
      name: 'svc',
      action: 'transfer',
      targetKind: 'organization',
      targetOwnerId: 'dst',
    },
    () => Promise.resolve(true),
    enterprise,
  )
  expect(moved).toEqual({ owner: 'organization:dst', name: 'svc', repositoryId: repoId })
  expect(repos.has('organization:src/svc')).toBe(false)
  expect(repos.get('organization:dst/svc')).toMatchObject({
    repositoryId: repoId,
    visibility: { kind: 'private' },
  })
  expect([...grants.values()].map((g) => `${g.owner}:${g.subject}`)).toEqual([
    `organization:dst:${memberSubject}`,
  ])
})

test('role capabilities compose without ranking write over moderate', () => {
  for (const [role, triage, moderate, write, maintain, admin] of [
    ['read', false, false, false, false, false],
    ['triage', true, false, false, false, false],
    ['moderate', true, true, false, false, false],
    ['write', true, false, true, false, false],
    ['maintain', true, true, true, true, false],
    ['admin', true, true, true, true, true],
  ] as const)
    expect(capabilities([role])).toEqual({
      triage,
      moderate,
      write,
      maintain,
      admin,
      editIssue: moderate || write,
    })
  expect(capabilities(['write', 'moderate'])).toMatchObject({
    write: true,
    moderate: true,
    maintain: false,
  })
})
