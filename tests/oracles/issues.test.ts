import { describe, expect, test } from 'vitest'
import { claimHandle, register } from '../../src/contexts/identity/domain/account.aggregate'
import { accountId } from '../../src/contexts/identity/domain/account-id.vo'
import { externalIdentity } from '../../src/contexts/identity/domain/external-identity.vo'
import { issue } from '../../src/contexts/issues/application/issue.command'
import { issueLookup } from '../../src/contexts/issues/application/issue-access.query'
import type { Issue, IssueComment } from '../../src/contexts/issues/domain/issue.aggregate'
import type { IssueStore } from '../../src/contexts/issues/domain/issue.repository'
import type { AnyRepositoryAccess } from '../../src/contexts/collaboration/contracts/repository-access.query.contract'
import type { SequenceStore } from '../../src/platform/execution/sequence.contract'
import { repositoryId } from '../../src/shared/kernel/repository-id'
import { handle, isReservedHandle } from '../../src/shared/primitives/handle'

function memorySequence(): SequenceStore {
  const counters = new Map<string, number>()
  return {
    next(scope) {
      const n = (counters.get(scope) ?? 0) + 1
      counters.set(scope, n)
      return Promise.resolve(n)
    },
  }
}

function memoryIssues(): IssueStore {
  const issues = new Map<string, Issue>()
  const comments: Array<IssueComment> = []
  return {
    list(repoId) {
      return Promise.resolve([...issues.values()].filter((i) => i.repositoryId === repoId))
    },
    byNumber(repoId, num) {
      return Promise.resolve(
        [...issues.values()].find((i) => i.repositoryId === repoId && i.number === num),
      )
    },
    save(record) {
      issues.set(record.id, record)
    },
    comments(issueId) {
      return Promise.resolve(comments.filter((c) => c.issueId === issueId))
    },
    addComment(comment) {
      comments.push(comment)
    },
  }
}

const repoA = repositoryId('11111111-1111-4111-8111-111111111111')
const repoB = repositoryId('22222222-2222-4222-8222-222222222222')
const alice = '33333333-3333-4333-8333-333333333333'
const bob = '44444444-4444-4444-8444-444444444444'

describe('unified handle & repository-scoped issues oracle', () => {
  test('handle normalizes @-prefixed slugs and rejects reserved route words', () => {
    expect(handle('@Alice-Dev')).toBe('alice-dev')
    expect(isReservedHandle('orgs')).toBe(true)
    expect(isReservedHandle('alice-dev')).toBe(false)
    for (const reserved of ['orgs', 'users', 'enterprises', 'api', 'settings', 'new']) {
      expect(() => handle(reserved)).toThrow('Reserved handle')
    }
    expect(() => handle('-bad')).toThrow('Invalid slug')
    expect(() => handle('a--b')).toThrow('Invalid slug')
  })

  test('claimHandle updates only the account owner', () => {
    const account = register(
      accountId(alice),
      externalIdentity('firebase', 'https://securetoken.google.com/demo', 'sub-1'),
      100,
    )
    const claimed = claimHandle(account, accountId(alice), '@Alice')
    expect(claimed.handle).toBe('alice')
    expect(() => claimHandle(account, accountId(bob), 'bob')).toThrow('Denied')
  })

  test('issues receive monotonic #1, #2, #3 per repository and enforce read vs write access', async () => {
    const store = memoryIssues()
    const seq = memorySequence()
    const writeAccess: AnyRepositoryAccess = (_kind, owner, name) =>
      Promise.resolve({
        repositoryId: name === 'alpha' ? repoA : repoB,
        owner,
        name,
        permission: 'write',
      })
    const readAccess: AnyRepositoryAccess = (_kind, owner, name) =>
      name !== 'alpha'
        ? Promise.reject(Error('Denied'))
        : Promise.resolve({ repositoryId: repoA, owner, name, permission: 'read' })

    const first = (await issue(
      store,
      seq,
      writeAccess,
      alice,
      {
        action: 'create',
        kind: 'organization',
        ownerId: 'acme',
        name: 'alpha',
        title: 'First',
        labels: 'bug, p1',
      },
      100,
    )) as { number: number }
    const second = (await issue(
      store,
      seq,
      writeAccess,
      alice,
      { action: 'create', kind: 'organization', ownerId: 'acme', name: 'alpha', title: 'Second' },
      200,
    )) as { number: number }
    const otherRepoFirst = (await issue(
      store,
      seq,
      writeAccess,
      alice,
      {
        action: 'create',
        kind: 'organization',
        ownerId: 'acme',
        name: 'beta',
        title: 'Other repo',
      },
      300,
    )) as { number: number }

    expect([first.number, second.number, otherRepoFirst.number]).toEqual([1, 2, 1])

    // Reader cannot create or close, but can view and comment
    await expect(
      issue(
        store,
        seq,
        readAccess,
        bob,
        {
          action: 'create',
          kind: 'organization',
          ownerId: 'acme',
          name: 'alpha',
          title: 'Blocked',
        },
        400,
      ),
    ).rejects.toThrow('Denied')

    await expect(
      issue(
        store,
        seq,
        readAccess,
        bob,
        {
          action: 'state',
          kind: 'organization',
          ownerId: 'acme',
          name: 'alpha',
          number: 1,
          state: 'closed',
        },
        400,
      ),
    ).rejects.toThrow('Denied')

    await issue(
      store,
      seq,
      readAccess,
      bob,
      {
        action: 'comment',
        kind: 'organization',
        ownerId: 'acme',
        name: 'alpha',
        number: 1,
        body: 'Looks good',
      },
      450,
    )

    await expect(
      issue(
        store,
        seq,
        readAccess,
        bob,
        {
          action: 'edit',
          kind: 'organization',
          ownerId: 'acme',
          name: 'alpha',
          number: 1,
          title: 'Tampered',
        },
        470,
      ),
    ).rejects.toThrow('Denied')

    await issue(
      store,
      seq,
      writeAccess,
      alice,
      {
        action: 'edit',
        kind: 'organization',
        ownerId: 'acme',
        name: 'alpha',
        number: 1,
        title: 'First (updated)',
        body: 'Details',
        labels: 'bug, p1',
      },
      480,
    )

    await issue(
      store,
      seq,
      writeAccess,
      alice,
      {
        action: 'state',
        kind: 'organization',
        ownerId: 'acme',
        name: 'alpha',
        number: 1,
        state: 'closed',
        reason: 'completed',
      },
      500,
    )

    const detail = (await issue(
      store,
      seq,
      readAccess,
      bob,
      { action: 'view', kind: 'organization', ownerId: 'acme', name: 'alpha', number: 1 },
      600,
    )) as { issue: Issue; comments: Array<IssueComment>; canWrite: boolean }

    expect(detail.issue.title).toBe('First (updated)')
    expect(detail.issue.body).toBe('Details')
    expect(detail.issue.state).toBe('closed')
    expect(detail.issue.stateReason).toBe('completed')
    expect(detail.issue.labels).toEqual(['bug', 'p1'])
    expect(detail.comments).toHaveLength(1)
    expect(detail.canWrite).toBe(false)

    // IssueLookup hides unauthorized repos
    const readerLookup = issueLookup(store, readAccess)
    expect(await readerLookup('organization', 'acme', 'alpha', 1)).toMatchObject({
      number: 1,
      state: 'closed',
    })
    expect(await readerLookup('organization', 'acme', 'beta', 1)).toBeNull()
  })
})
