import { createUserDirectory } from '../../src/modules/identity/application/identity-directory.services'
import { handle } from '../../src/shared/primitives/handle'
import { capabilities } from '../../src/modules/collaboration/domain/collaboration-repository.aggregates'
import { describe, expect, test } from 'vitest'
import type { AccessibleRepository } from '../../src/modules/collaboration/ports/collaboration-repository-access.ports'
import { discussionWorkQuery } from '../../src/modules/discussions/application/discussions-discussion-access.queries'
import {
  setDiscussionAnswer,
  startDiscussion,
} from '../../src/modules/discussions/domain/discussions-discussion.aggregates'
import type { Discussion } from '../../src/modules/discussions/domain/discussions-discussion.aggregates'
import type { DiscussionStore } from '../../src/modules/discussions/domain/discussions-discussion.repositories'
import { issueWorkQuery } from '../../src/modules/issues/application/issues-issue-access.queries'
import { openIssue, setIssueState } from '../../src/modules/issues/domain/issues-issue.aggregates'
import type { Issue } from '../../src/modules/issues/domain/issues-issue.aggregates'
import type { IssueStore } from '../../src/modules/issues/domain/issues-issue.repositories'
import { queryMyWorkFeed } from '../../src/modules/my-work/application/my-work-feed.queries'
import { repositoryId } from '../../src/shared/kernel/repository-id'

const alice = '11111111-1111-4111-8111-111111111111'
const bob = '22222222-2222-4222-8222-222222222222'
const repoPersonal = repositoryId('33333333-3333-4333-8333-333333333333')
const repoOrg = repositoryId('44444444-4444-4444-8444-444444444444')
const repoSecret = repositoryId('55555555-5555-4555-8555-555555555555')

function makeIssueStore(items: Array<Issue>) {
  const calls = { list: 0, listByRepositories: 0, listByAuthor: 0, listByAssignee: 0 }
  const store: IssueStore = {
    commentCounts: (ids) => Promise.resolve(new Map(ids.map((id) => [id, 3]))),
    reactions: () => Promise.resolve([]),
    setReaction: () => {
      throw Error('Unexpected write')
    },
    list: (repoId) => {
      calls.list += 1
      return Promise.resolve(items.filter((i) => i.repositoryId === repoId))
    },
    listByRepositories: (repoIds) => {
      calls.listByRepositories += 1
      const allowed = new Set(repoIds)
      return Promise.resolve(items.filter((i) => allowed.has(i.repositoryId)))
    },
    listByAuthor: (authorId) => {
      calls.listByAuthor += 1
      return Promise.resolve(items.filter((i) => i.author === authorId))
    },
    listByAssignee: (assigneeId) => {
      calls.listByAssignee += 1
      return Promise.resolve(items.filter((i) => i.assignees.includes(assigneeId)))
    },
    byNumber: () => Promise.resolve(undefined),
    save: () => {},
    comments: () => Promise.resolve([]),
    addComment: () => {},
    labels: () => Promise.resolve([]),
    saveLabels: () => {
      throw Error('Unexpected write')
    },
    listMilestones: () => Promise.resolve([]),
    milestoneByNumber: () => Promise.resolve(undefined),
    saveMilestone: () => {},
    deleteMilestone: () => {},
    sublinkByChild: () => Promise.resolve(undefined),
    sublinksByParent: () => Promise.resolve([]),
    saveSublink: () => {},
    deleteSublink: () => {},
    dependenciesOfBlocked: () => Promise.resolve([]),
    dependenciesOfBlocking: () => Promise.resolve([]),
    dependencyByPair: () => Promise.resolve(undefined),
    saveDependency: () => {},
    deleteDependency: () => {},
  }
  return { store, calls }
}

function makeDiscussionStore(items: Array<Discussion>) {
  const calls = { list: 0, listByRepositories: 0, listByAuthor: 0 }
  const store: DiscussionStore = {
    list: (repoId) => {
      calls.list += 1
      return Promise.resolve(items.filter((d) => d.repositoryId === repoId))
    },
    listByRepositories: (repoIds) => {
      calls.listByRepositories += 1
      const allowed = new Set(repoIds)
      return Promise.resolve(items.filter((d) => allowed.has(d.repositoryId)))
    },
    listByAuthor: (authorId) => {
      calls.listByAuthor += 1
      return Promise.resolve(items.filter((d) => d.author === authorId))
    },
    byNumber: () => Promise.resolve(null),
    save: () => {},
    comments: () => Promise.resolve([]),
    addComment: () => {},
  }
  return { store, calls }
}

const accessible: ReadonlyArray<AccessibleRepository> = [
  {
    repositoryId: repoPersonal,
    ownerKind: 'personal',
    ownerId: alice,
    owner: `personal:${alice}`,
    name: 'notes',
    abilities: { ...capabilities(['admin']) },
    permission: 'admin',
    archived: false,
  },
  {
    repositoryId: repoOrg,
    ownerKind: 'organization',
    ownerId: 'acme',
    owner: 'organization:acme',
    name: 'core',
    abilities: { ...capabilities(['write']) },
    permission: 'write',
    archived: true,
  },
]

describe('My Work cross-repository aggregation oracle', () => {
  test('aggregates issues in a single batch query, enforces authorization allowlist, filters, paginates, and deduplicates labels', async () => {
    const i1 = openIssue(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      repoPersonal,
      1,
      alice,
      'Fix auth flow',
      '',
      ['bug'],
      1000,
      [bob],
    )
    const i2 = openIssue(
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      repoOrg,
      2,
      bob,
      'Refactor ledger',
      '',
      ['architecture'],
      2000,
      [alice],
    )
    const i3 = setIssueState(
      openIssue(
        'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        repoOrg,
        3,
        alice,
        'Old closed task',
        '',
        ['bug'],
        500,
        [],
      ),
      'closed',
      'completed',
      3000,
    )
    const leaked = openIssue(
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      repoSecret,
      99,
      alice,
      'Secret repo issue',
      '',
      ['secret'],
      9999,
      [alice],
    )

    const { store: issues, calls } = makeIssueStore([i1, i2, i3, leaked])
    const { store: discussions } = makeDiscussionStore([])
    let displayCalls = 0
    const labels: Record<string, string> = { [alice]: 'alice', [bob]: 'bob' }
    const deps = {
      accessibleRepositories: () => Promise.resolve(accessible),
      queryIssues: issueWorkQuery(issues),
      queryDiscussions: discussionWorkQuery(discussions),
      directory: createUserDirectory({
        resolveHandle: () => Promise.resolve(null),
        load(id) {
          displayCalls++
          return Promise.resolve({
            id,
            status: 'active',
            registeredAt: 1,
            bindings: [],
            handle: handle(labels[id]),
          })
        },
      }),
    }

    const openPage = await queryMyWorkFeed(deps, alice, {
      kind: 'issues',
      state: 'open',
      limit: 1,
    })
    expect(openPage.kind).toBe('issues')
    if (openPage.kind !== 'issues') return
    expect(calls.list).toBe(0)
    expect(calls.listByRepositories).toBe(1)
    expect(openPage.items).toHaveLength(1)
    expect(openPage.items[0]).toMatchObject({
      commentCount: 3,
      owner: 'acme',
      repo: 'core',
      number: 2,
      archived: true,
      authorLabel: '@bob',
    })
    expect(openPage.nextCursor).toBe('1')
    expect(openPage.facets.labels).toEqual(['architecture', 'bug'])
    expect(displayCalls).toBe(2)

    const assignedPage = await queryMyWorkFeed(deps, alice, {
      kind: 'issues',
      state: 'all',
      issueScope: 'assigned',
    })
    expect(calls.listByAssignee).toBe(1)
    expect(assignedPage.items.map((i) => i.title)).toEqual(['Refactor ledger'])

    const unauthorizedRepo = await queryMyWorkFeed(deps, alice, {
      kind: 'issues',
      repository: 'secret/private',
    })
    expect(unauthorizedRepo.items).toEqual([])
    expect(unauthorizedRepo.nextCursor).toBeNull()
  })

  test('aggregates discussions across repositories and filters by category, answered, and author scope', async () => {
    const d1 = startDiscussion(
      'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      repoPersonal,
      1,
      alice,
      'qna',
      'How to deploy?',
      '',
      1000,
    )
    const d2 = setDiscussionAnswer(
      startDiscussion(
        'ffffffff-ffff-4fff-8fff-ffffffffffff',
        repoOrg,
        2,
        bob,
        'qna',
        'Answered question',
        '',
        2000,
      ),
      '12121212-1212-4212-8212-121212121212',
      2500,
    )
    const secretDiscussion = startDiscussion(
      '13131313-1313-4313-8313-131313131313',
      repoSecret,
      1,
      alice,
      'general',
      'Do not leak',
      '',
      9000,
    )

    const { store: issues } = makeIssueStore([])
    const { store: discussions, calls } = makeDiscussionStore([d1, d2, secretDiscussion])
    const deps = {
      accessibleRepositories: () => Promise.resolve(accessible),
      queryIssues: issueWorkQuery(issues),
      queryDiscussions: discussionWorkQuery(discussions),
      directory: {
        displayUser: (uid: string) => Promise.resolve(uid === alice ? 'alice' : 'bob'),
      },
    }

    const unanswered = await queryMyWorkFeed(deps, alice, {
      kind: 'discussions',
      category: 'qna',
      answered: 'unanswered',
    })
    expect(unanswered.kind).toBe('discussions')
    if (unanswered.kind !== 'discussions') return
    expect(calls.list).toBe(0)
    expect(calls.listByRepositories).toBe(1)
    expect(unanswered.items.map((d) => `${d.owner}/${d.repo}#${d.number}`)).toEqual([
      'alice/notes#1',
    ])

    const created = await queryMyWorkFeed(deps, alice, {
      kind: 'discussions',
      discussionScope: 'created',
    })
    expect(calls.listByAuthor).toBe(1)
    expect(created.items).toHaveLength(1)
    expect(created.items[0].title).toBe('How to deploy?')
  })
})
