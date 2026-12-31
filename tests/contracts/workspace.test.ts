import { expect, expectTypeOf, test } from 'vitest'
import {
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
