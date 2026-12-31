import { capabilities } from '../../src/modules/collaboration/domain/collaboration-repository.aggregates'
import { describe, expect, test } from 'vitest'
import type {
  AnyRepositoryAccess,
  RepositoryAssigneeEligibility,
} from '../../src/modules/collaboration/ports/collaboration-repository-access.ports'
import {
  claimHandle,
  register,
} from '../../src/modules/identity/domain/identity-account.aggregates'
import { accountId } from '../../src/modules/identity/domain/identity-account-id.value-objects'
import { externalIdentity } from '../../src/modules/identity/domain/identity-external-identity.value-objects'
import { issue } from '../../src/modules/issues/application/issues-issue.commands'
import { issueLookup } from '../../src/modules/issues/application/issues-issue-access.queries'
import { issueRelation } from '../../src/modules/issues/application/issues-issue-relation.commands'
import { milestone } from '../../src/modules/issues/application/issues-milestone.commands'
import type { IssueActivityEvent } from '../../src/modules/issues/domain/issues-issue-activity.events'
import type { Issue, IssueComment } from '../../src/modules/issues/domain/issues-issue.aggregates'
import type { IssueStore } from '../../src/modules/issues/domain/issues-issue.repositories'
import type {
  IssueDependency,
  IssueSublink,
} from '../../src/modules/issues/domain/issues-issue-relation.entities'
import type { Milestone } from '../../src/modules/issues/domain/issues-milestone.aggregates'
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
  const votes = new Map<string, { actor: string; kind: 'thumbsUp' | 'heart' }>()
  const comments: Array<IssueComment> = []
  const milestones = new Map<string, Milestone>()
  const sublinks = new Map<string, IssueSublink>()
  const dependencies = new Map<string, IssueDependency>()
  return {
    list(repoId) {
      return Promise.resolve([...issues.values()].filter((i) => i.repositoryId === repoId))
    },
    listByRepositories(repoIds) {
      const allowed = new Set(repoIds)
      return Promise.resolve([...issues.values()].filter((i) => allowed.has(i.repositoryId)))
    },
    listByAuthor(authorId) {
      return Promise.resolve([...issues.values()].filter((i) => i.author === authorId))
    },
    listByAssignee(assigneeId) {
      return Promise.resolve([...issues.values()].filter((i) => i.assignees.includes(assigneeId)))
    },
    byNumber(repoId, num) {
      return Promise.resolve(
        [...issues.values()].find((i) => i.repositoryId === repoId && i.number === num),
      )
    },
    save(record) {
      issues.set(record.id, record)
    },
    commentCounts: (ids) =>
      Promise.resolve(
        new Map(ids.map((id) => [id, comments.filter((c) => c.issueId === id).length])),
      ),
    reactions: (id) =>
      Promise.resolve(
        [...votes].filter(([key]) => key.startsWith(id + ':')).map(([, vote]) => vote),
      ),
    setReaction(id, actor, kind, active) {
      const key = [id, actor, kind].join(':')
      if (active) votes.set(key, { actor, kind })
      else votes.delete(key)
    },
    comments(issueId) {
      return Promise.resolve(comments.filter((c) => c.issueId === issueId))
    },
    addComment(comment) {
      comments.push(comment)
    },
    labels: () =>
      Promise.resolve(['bug', 'p1'].map((name) => ({ name, color: '#0969da', description: '' }))),
    saveLabels: () => {
      throw Error('Unexpected write')
    },
    listMilestones(repoId) {
      return Promise.resolve([...milestones.values()].filter((m) => m.repositoryId === repoId))
    },
    milestoneByNumber(repoId, num) {
      return Promise.resolve(milestones.get(repoId + ':' + num))
    },
    saveMilestone(record) {
      milestones.set(record.repositoryId + ':' + record.number, record)
    },
    deleteMilestone(repoId, num) {
      milestones.delete(repoId + ':' + num)
    },
    sublinkByChild(childIssueId) {
      return Promise.resolve(sublinks.get(childIssueId))
    },
    sublinksByParent(parentIssueId) {
      return Promise.resolve(
        [...sublinks.values()].filter((link) => link.parentIssueId === parentIssueId),
      )
    },
    saveSublink(link) {
      sublinks.set(link.childIssueId, link)
    },
    deleteSublink(childIssueId) {
      sublinks.delete(childIssueId)
    },
    dependenciesOfBlocked(blockedIssueId) {
      return Promise.resolve(
        [...dependencies.values()].filter((dep) => dep.blockedIssueId === blockedIssueId),
      )
    },
    dependenciesOfBlocking(blockingIssueId) {
      return Promise.resolve(
        [...dependencies.values()].filter((dep) => dep.blockingIssueId === blockingIssueId),
      )
    },
    dependencyByPair(blockedIssueId, blockingIssueId) {
      return Promise.resolve(dependencies.get(blockedIssueId + ':' + blockingIssueId))
    },
    saveDependency(dep) {
      dependencies.set(dep.blockedIssueId + ':' + dep.blockingIssueId, dep)
    },
    deleteDependency(blockedIssueId, blockingIssueId) {
      dependencies.delete(blockedIssueId + ':' + blockingIssueId)
    },
  }
}

const repoA = repositoryId('11111111-1111-4111-8111-111111111111')
const repoB = repositoryId('22222222-2222-4222-8222-222222222222')
const alice = '33333333-3333-4333-8333-333333333333'
const bob = '44444444-4444-4444-8444-444444444444'
const charlie = '55555555-5555-4555-8555-555555555555'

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
        abilities: { ...capabilities(['write']), createIssue: true },
        permission: 'write',
      })
    const readAccess: AnyRepositoryAccess = (_kind, owner, name) =>
      name !== 'alpha'
        ? Promise.reject(Error('Denied'))
        : Promise.resolve({
            repositoryId: repoA,
            owner,
            name,
            abilities: { ...capabilities(['read']), createIssue: false },
            permission: 'read',
          })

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

  test('phase 1: assignees eligibility, milestones lifecycle, and activity events', async () => {
    const store = memoryIssues()
    const seq = memorySequence()
    const events: Array<IssueActivityEvent> = []
    const writeAccess: AnyRepositoryAccess = (_kind, owner, name) =>
      Promise.resolve({
        repositoryId: repoA,
        owner,
        name,
        abilities: { ...capabilities(['write']), createIssue: true },
        permission: 'write',
      })
    const readAccess: AnyRepositoryAccess = (_kind, owner, name) =>
      Promise.resolve({
        repositoryId: repoA,
        owner,
        name,
        abilities: { ...capabilities(['read']), createIssue: false },
        permission: 'read',
      })
    const eligibility: RepositoryAssigneeEligibility = (_kind, _owner, _repo, target) =>
      Promise.resolve(target === alice || target === bob)

    // Reader cannot create milestones
    await expect(
      milestone(
        store,
        seq,
        readAccess,
        { action: 'create', kind: 'organization', ownerId: 'acme', name: 'alpha', title: 'Q1' },
        100,
      ),
    ).rejects.toThrow('Denied')

    const ms = (await milestone(
      store,
      seq,
      writeAccess,
      {
        action: 'create',
        kind: 'organization',
        ownerId: 'acme',
        name: 'alpha',
        title: 'Q1 Audit',
        dueOn: '2026-06-30',
      },
      100,
    )) as { number: number }
    expect(ms.number).toBe(1)

    // Creating an issue with ineligible assignee or missing milestone fails
    await expect(
      issue(
        store,
        seq,
        writeAccess,
        alice,
        {
          action: 'create',
          kind: 'organization',
          ownerId: 'acme',
          name: 'alpha',
          title: 'Bad assignee',
          assignees: [charlie],
        },
        110,
        { assigneeEligible: eligibility },
      ),
    ).rejects.toThrow('Ineligible assignee')

    await expect(
      issue(
        store,
        seq,
        writeAccess,
        alice,
        {
          action: 'create',
          kind: 'organization',
          ownerId: 'acme',
          name: 'alpha',
          title: 'Bad milestone',
          milestoneNumber: 99,
        },
        120,
        { assigneeEligible: eligibility },
      ),
    ).rejects.toThrow('Milestone not found')

    await issue(
      store,
      seq,
      writeAccess,
      alice,
      {
        action: 'create',
        kind: 'organization',
        ownerId: 'acme',
        name: 'alpha',
        title: 'Compliance task',
        milestoneNumber: 1,
      },
      130,
      { assigneeEligible: eligibility, emitActivity: (e) => events.push(e) },
    )

    // Cannot delete milestone while linked to an issue
    await expect(
      milestone(
        store,
        seq,
        writeAccess,
        { action: 'delete', kind: 'organization', ownerId: 'acme', name: 'alpha', number: 1 },
        140,
      ),
    ).rejects.toThrow()

    await issue(
      store,
      seq,
      writeAccess,
      alice,
      {
        action: 'assign',
        kind: 'organization',
        ownerId: 'acme',
        name: 'alpha',
        number: 1,
        assignee: bob,
      },
      150,
      { assigneeEligible: eligibility, emitActivity: (e) => events.push(e) },
    )

    await issue(
      store,
      seq,
      writeAccess,
      alice,
      {
        action: 'setMilestone',
        kind: 'organization',
        ownerId: 'acme',
        name: 'alpha',
        number: 1,
        milestoneNumber: null,
      },
      160,
    )

    // Deleting milestone now succeeds once unlinked
    await expect(
      milestone(
        store,
        seq,
        writeAccess,
        { action: 'delete', kind: 'organization', ownerId: 'acme', name: 'alpha', number: 1 },
        170,
      ),
    ).resolves.toMatchObject({ deleted: true })

    expect(events.map((e) => e.type)).toEqual(['issues.created', 'issues.assigned'])
    expect(events[1].assignees).toEqual([bob])
  })

  test('phase 3: sub-issue tree invariants, DAG cycle rejection, and cross-repo redaction', async () => {
    const store = memoryIssues()
    const seq = memorySequence()
    const fullAccess: AnyRepositoryAccess = (_kind, owner, name) =>
      Promise.resolve({
        repositoryId: name === 'alpha' ? repoA : repoB,
        owner,
        name,
        abilities: { ...capabilities(['write']), createIssue: true },
        permission: 'write',
      })
    const alphaOnlyAccess: AnyRepositoryAccess = (_kind, owner, name) =>
      name === 'alpha'
        ? Promise.resolve({
            repositoryId: repoA,
            owner,
            name,
            abilities: { ...capabilities(['read']), createIssue: false },
            permission: 'read',
          })
        : Promise.reject(Error('Denied'))

    for (const title of ['Task A', 'Task B', 'Task C']) {
      await issue(
        store,
        seq,
        fullAccess,
        alice,
        { action: 'create', kind: 'organization', ownerId: 'acme', name: 'alpha', title },
        100,
      )
    }
    await issue(
      store,
      seq,
      fullAccess,
      alice,
      {
        action: 'create',
        kind: 'organization',
        ownerId: 'acme',
        name: 'secret',
        title: 'Confidential blocker',
      },
      100,
    )

    // Sub-issues: #1 -> #2, reject second parent for #2, reject cycle #2 -> #1
    await issueRelation(
      store,
      fullAccess,
      alice,
      {
        action: 'addSubIssue',
        kind: 'organization',
        ownerId: 'acme',
        ownerHandle: 'acme',
        name: 'alpha',
        number: 1,
        targetKind: 'organization',
        targetOwnerId: 'acme',
        targetOwnerHandle: 'acme',
        targetRepo: 'alpha',
        targetNumber: 2,
      },
      200,
    )

    await expect(
      issueRelation(
        store,
        fullAccess,
        alice,
        {
          action: 'addSubIssue',
          kind: 'organization',
          ownerId: 'acme',
          name: 'alpha',
          number: 3,
          targetKind: 'organization',
          targetOwnerId: 'acme',
          targetRepo: 'alpha',
          targetNumber: 2,
        },
        210,
      ),
    ).rejects.toThrow('already has a parent')

    await expect(
      issueRelation(
        store,
        fullAccess,
        alice,
        {
          action: 'addSubIssue',
          kind: 'organization',
          ownerId: 'acme',
          name: 'alpha',
          number: 2,
          targetKind: 'organization',
          targetOwnerId: 'acme',
          targetRepo: 'alpha',
          targetNumber: 1,
        },
        220,
      ),
    ).rejects.toThrow()

    // DAG: #1 blocked by #2, #2 blocked by #3 => #3 blocked by #1 MUST fail
    await issueRelation(
      store,
      fullAccess,
      alice,
      {
        action: 'addBlockedBy',
        kind: 'organization',
        ownerId: 'acme',
        ownerHandle: 'acme',
        name: 'alpha',
        number: 1,
        targetKind: 'organization',
        targetOwnerId: 'acme',
        targetOwnerHandle: 'acme',
        targetRepo: 'alpha',
        targetNumber: 2,
      },
      300,
    )
    await issueRelation(
      store,
      fullAccess,
      alice,
      {
        action: 'addBlockedBy',
        kind: 'organization',
        ownerId: 'acme',
        ownerHandle: 'acme',
        name: 'alpha',
        number: 2,
        targetKind: 'organization',
        targetOwnerId: 'acme',
        targetOwnerHandle: 'acme',
        targetRepo: 'alpha',
        targetNumber: 3,
      },
      310,
    )
    await expect(
      issueRelation(
        store,
        fullAccess,
        alice,
        {
          action: 'addBlockedBy',
          kind: 'organization',
          ownerId: 'acme',
          name: 'alpha',
          number: 3,
          targetKind: 'organization',
          targetOwnerId: 'acme',
          targetRepo: 'alpha',
          targetNumber: 1,
        },
        320,
      ),
    ).rejects.toThrow()

    // Cross-repo blocker: #1 blocked by secret#1 -> redacted for reader without secret repo access
    await issueRelation(
      store,
      fullAccess,
      alice,
      {
        action: 'addBlockedBy',
        kind: 'organization',
        ownerId: 'acme',
        ownerHandle: 'acme',
        name: 'alpha',
        number: 1,
        targetKind: 'organization',
        targetOwnerId: 'acme',
        targetOwnerHandle: 'acme',
        targetRepo: 'secret',
        targetNumber: 1,
      },
      330,
    )

    const bobRel = (await issueRelation(
      store,
      alphaOnlyAccess,
      bob,
      { action: 'view', kind: 'organization', ownerId: 'acme', name: 'alpha', number: 1 },
      340,
    )) as { blockedBy: Array<{ redacted: boolean; title: string; ref: unknown }> }

    const redacted = bobRel.blockedBy.find((item) => item.redacted)
    expect(redacted).toBeDefined()
    expect(redacted?.ref).toBeNull()
    expect(redacted?.title).not.toContain('Confidential')
  })
})

test('resolved issue entry preserves repository authorization and shared command semantics', async () => {
  const issues = memoryIssues()
  const sequence = memorySequence()
  const target = { kind: 'organization', ownerId: 'acme', name: 'app' } as const
  const repoAccess: AnyRepositoryAccess = (kind, owner, name) => {
    expect([kind, owner, name]).toEqual(['organization', 'acme', 'app'])
    return Promise.resolve({
      repositoryId: repoA,
      owner,
      name,
      abilities: { ...capabilities(['write']), createIssue: true },
      permission: 'write',
    })
  }
  const actor = '33333333-3333-4333-8333-333333333333'
  const events: Array<IssueActivityEvent> = []
  const mentions: Array<string> = []
  const hooks = {
    resolveMentions: (body?: string) => {
      mentions.push(body ?? '')
      return Promise.resolve([actor])
    },
    emitActivity: (event: IssueActivityEvent) => events.push(event),
  }
  await issue(
    issues,
    sequence,
    repoAccess,
    actor,
    { ...target, action: 'create', title: 'Example', body: '@reader' },
    1,
    hooks,
  )
  expect(events[0].mentionedAccountIds).toEqual([actor])
  const list = await issue(
    issues,
    sequence,
    repoAccess,
    '33333333-3333-4333-8333-333333333333',
    { action: 'list', kind: 'organization', ownerId: 'acme', name: 'app' },
    2,
  )
  expect(list).toMatchObject({ items: [{ number: 1, title: 'Example' }] })
  await expect(
    issue(
      issues,
      sequence,
      () => Promise.reject(Error('Denied')),
      actor,
      { ...target, action: 'list' },
      3,
    ),
  ).rejects.toThrow('Denied')
  await expect(
    issue(
      issues,
      sequence,
      () => Promise.reject(Error('Denied')),
      actor,
      { ...target, action: 'create', body: 'private' },
      4,
      hooks,
    ),
  ).rejects.toThrow('Denied')
  expect(mentions).toEqual(['@reader'])
  expect(events).toHaveLength(1)
})
