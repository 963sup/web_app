import {
  readInvites,
  readRoleSettings,
} from '../../src/modules/organization/application/organization-workspace.dtos'
import {
  readMethods,
  readSessions,
} from '../../src/modules/identity/application/identity-governance.dtos'
import { readCandidates } from '../../src/modules/enterprise/application/enterprise-workspace.dtos'
import type { WorkspaceContext } from '../../src/interfaces/web/workspace-context.server'
import { expect, expectTypeOf, test } from 'vitest'
import {
  checkedWorkforce,
  parseGovernance,
  parseWorkspace,
  validateWorkspaceResult,
} from '../../src/interfaces/web/workspace-contract'
import type { WorkspaceResult } from '../../src/interfaces/web/workspace-contract'
import {
  parseWorkforce,
  validateWorkforceResult,
} from '../../src/modules/operations/application/operations-api.dtos'

const repo = { owner: 'o', repo: 'r' }
const issue = { op: 'issue', action: 'create', ...repo, title: 'Example' } as const

test('requests select the result and reject foreign fields and unknown operations', () => {
  expectTypeOf<WorkspaceResult<typeof issue>>().toMatchTypeOf<{ id: string; number: number }>()
  expect(parseWorkspace(issue)).toEqual(issue)
  for (const input of [
    null,
    [],
    { op: '__proto__' },
    { op: 'home', action: 'constructor' },
    { op: 'home', action: '' },
    { op: 'issue', action: 'create', ...repo },
    { ...issue, action: 'approve' },
    { ...issue, revision: 1 },
    { ...issue, title: 1 },
    { ...issue, assignees: ['a', false] },
  ]) {
    expect(() => parseWorkspace(input)).toThrow()
  }
  expect(validateWorkspaceResult(issue, { id: 'i', number: 1 })).toEqual({ id: 'i', number: 1 })
  expect(() => validateWorkspaceResult(issue, { number: 1 })).toThrow()
})

test('nested relation projections require valid rows and permissions', () => {
  const query = parseWorkspace({ op: 'issueRelation', action: 'view', ...repo, number: 1 })
  const view = { canWrite: false, parent: null, subIssues: [], blockedBy: [], blocking: [] }
  expect(validateWorkspaceResult(query, view)).toEqual(view)
  for (const bad of [
    { ...view, canWrite: 'false' },
    { ...view, blocking: [{}] },
  ])
    expect(() => validateWorkspaceResult(query, bad)).toThrow()
})

test('workflow run only exposes a finished result or a rejection', () => {
  const run = {
    op: 'actions',
    action: 'run',
    ...repo,
    repositoryId: 'r',
    id: 'f',
    revision: 1,
    requestId: 'x',
  }
  const query = parseWorkspace(run)
  expect(() => parseWorkspace({ ...run, preview: 1 })).toThrow()
  expect(() => validateWorkspaceResult(query, { pending: true })).toThrow()
  for (const result of [{ runId: 'id' }, { error: 'denied' }])
    expect(validateWorkspaceResult(query, result)).toEqual(result)
})

test('workforce validates decisions and returned identifiers', () => {
  const input = { action: 'decideSalaryBand', id: 'a', status: 'approved', reason: 'ok' }
  const command = parseWorkforce(input)
  expect(() => parseWorkforce({ ...input, status: 'draft' })).toThrow()
  expect(() => parseWorkforce({ ...input, rate: 2 })).toThrow()
  expect(validateWorkforceResult(command, { id: 'a' })).toEqual({ id: 'a' })
  expect(() => validateWorkforceResult(command, { id: 1 })).toThrow()
})

test('workspace session exposes only identity and the transaction timestamp', () => {
  expectTypeOf<keyof WorkspaceContext>().toEqualTypeOf<'actor' | 'now'>()
})

test('my work validates filter values and the facets of each feed', () => {
  const input = { op: 'myWork', kind: 'issues', sort: 'updated', scope: 'assigned', state: 'open' }
  const request = parseWorkspace(input)
  const page = {
    kind: 'issues',
    items: [],
    nextCursor: null,
    facets: { repositories: [], labels: [], authors: [], assignees: [] },
  }
  expect(validateWorkspaceResult(request, page)).toEqual(page)
  expect(() => parseWorkspace({ ...input, sort: 'recent' })).toThrow()
  expect(() => validateWorkspaceResult(request, { ...page, kind: 'discussions' })).toThrow()
})

test('social and achievement lists reject incomplete nested rows', () => {
  const social = parseWorkspace({ op: 'social', action: 'followers', target: 'a' })
  const badges = parseWorkspace({ op: 'achievements', target: 'a' })
  expect(validateWorkspaceResult(social, { kind: 'followers', items: [] })).toEqual({
    kind: 'followers',
    items: [],
  })
  expect(() =>
    validateWorkspaceResult(social, { kind: 'followers', items: [{ handle: 'a' }] }),
  ).toThrow()
  expect(validateWorkspaceResult(badges, { handle: 'a', badges: [] })).toEqual({
    handle: 'a',
    badges: [],
  })
  expect(() => validateWorkspaceResult(badges, { handle: 'a', badges: [{ tier: 1 }] })).toThrow()
})

test('governance is closed to unknown operations, mixed contexts and invalid primitive types', () => {
  const valid = {
    op: 'enterprise',
    action: 'policy',
    enterprise: 'acme',
    allowOutsideCollaborators: false,
  }
  expect(parseGovernance(valid)).toEqual(valid)
  for (const input of [
    null,
    [],
    { op: 'unknown' },
    { ...valid, action: 'archive' },
    { ...valid, repositoryId: 'x' },
    {
      op: 'repository',
      action: 'create',
      org: 'foreign',
      kind: 'organization',
      ownerId: 'org',
      name: 'repo',
    },
    { ...valid, allowOutsideCollaborators: 'true' },
    { op: 'repository', action: 'grant', revision: '1' },
    { op: 'team', action: 'policy' },
  ])
    expect(() => parseGovernance(input)).toThrow()
})
test('workforce transport rejects an unrelated successful response', async () => {
  await expect(
    checkedWorkforce({ action: 'view', organizationId: 'acme' }, () =>
      Promise.resolve({ id: 'incorrect' }),
    ),
  ).rejects.toThrow('Invalid workforce response')
})

test('management screens reject mismatched role, session and directory projections', () => {
  const method = { id: 'm', provider: 'line', boundAt: 1 }
  expect(readMethods([method])).toBe(true)
  expect(readSessions([method])).toBe(false)
  expect(readSessions([{ id: 's', issued: 1, expires: 2, current: true }])).toBe(true)
  expect(readCandidates([{ user: 'a', label: 'Ada' }])).toBe(true)
  expect(readCandidates([{ user: 'a' }])).toBe(false)
  expect(readInvites([{ id: 'i', org: 'o', status: 'pending' }])).toBe(false)
  const roles = {
    revision: 1,
    base: 'none',
    max: 'read',
    effective: 'none',
    review: [],
    limits: [],
    readIssues: true,
    grants: [],
    members: [],
    teams: [],
  }
  expect(readRoleSettings(roles)).toBe(true)
  expect(readRoleSettings({ ...roles, revision: '1' })).toBe(false)
})
