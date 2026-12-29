import { describe, expect, test } from 'vitest'
import type { UserDirectoryPort } from '../../src/modules/identity/ports/identity-directory.ports'
import { follow } from '../../src/modules/social/application/social-follow.commands'
import type {
  SocialListDto,
  SocialSummaryDto,
} from '../../src/modules/social/application/social-follow.dtos'
import type {
  FollowEdge,
  SocialCounter,
} from '../../src/modules/social/domain/social-follow.aggregates'
import type { SocialStore } from '../../src/modules/social/domain/social-follow.repositories'

const alice = '11111111-1111-4111-8111-111111111111'
const bob = '22222222-2222-4222-8222-222222222222'
const carol = '33333333-3333-4333-8333-333333333333'

function memorySocialStore(): SocialStore {
  const edges = new Map<string, FollowEdge>()
  const counters = new Map<string, SocialCounter>()
  return {
    getFollow: (edgeId) => Promise.resolve(edges.get(edgeId)),
    listFollowers: (accountId) =>
      Promise.resolve([...edges.values()].filter((edge) => edge.followeeId === accountId)),
    listFollowing: (accountId) =>
      Promise.resolve([...edges.values()].filter((edge) => edge.followerId === accountId)),
    saveFollow: (edge) => {
      edges.set(edge.id, edge)
    },
    deleteFollow: (edgeId) => {
      edges.delete(edgeId)
    },
    getCounter: (accountId) => Promise.resolve(counters.get(accountId)),
    saveCounter: (counter) => {
      counters.set(counter.accountId, counter)
    },
  }
}

function fakeDirectory(): UserDirectoryPort {
  const users = new Map<string, { id: string; slug: string }>([
    ['alice', { id: alice, slug: 'alice' }],
    ['bob', { id: bob, slug: 'bob' }],
    ['carol', { id: carol, slug: 'carol' }],
  ])
  const byId = new Map<string, string>([
    [alice, '@alice'],
    [bob, '@bob'],
    [carol, '@carol'],
  ])
  return {
    displayUser: (uid) => Promise.resolve(byId.get(uid) ?? uid),
    resolveOwner: (raw) => {
      if (typeof raw !== 'string') return Promise.reject(Error('Not found'))
      if (raw === 'acme') {
        return Promise.resolve({ kind: 'organization', targetId: 'acme', slug: 'acme' })
      }
      const found = users.get(raw)
      if (!found) return Promise.reject(Error('Not found'))
      return Promise.resolve({ kind: 'personal', targetId: found.id, slug: found.slug })
    },
    resolveUserTarget: () => Promise.resolve(''),
    resolveMentions: () => Promise.resolve([]),
  }
}

describe('social follow oracle', () => {
  test('rejects self-follow and organization targets', async () => {
    const store = memorySocialStore()
    const directory = fakeDirectory()

    await expect(
      follow(store, directory, alice, { action: 'follow', target: 'alice' }, 100),
    ).rejects.toThrow('Cannot follow self')

    await expect(
      follow(store, directory, alice, { action: 'follow', target: 'acme' }, 100),
    ).rejects.toThrow('Only personal accounts can be followed')

    await expect(
      follow(store, directory, alice, { action: 'follow', target: 'ghost' }, 100),
    ).rejects.toThrow('Not found')
  })

  test('maintains idempotent counters across duplicate follow and unfollow', async () => {
    const store = memorySocialStore()
    const directory = fakeDirectory()

    await follow(store, directory, alice, { action: 'follow', target: 'bob' }, 100)
    // Repeated follow must NOT double-increment counters.
    const dup = await follow(store, directory, alice, { action: 'follow', target: 'bob' }, 101)
    expect(dup).toEqual({ following: true, followerCount: 1 })

    await follow(store, directory, carol, { action: 'follow', target: 'bob' }, 102)

    const bobSummary = (await follow(
      store,
      directory,
      alice,
      { action: 'summary', target: 'bob' },
      103,
    )) as SocialSummaryDto
    expect(bobSummary).toEqual({
      targetHandle: 'bob',
      followerCount: 2,
      followingCount: 0,
      isFollowing: true,
      isSelf: false,
    })

    const aliceSummary = (await follow(
      store,
      directory,
      alice,
      { action: 'summary', target: 'alice' },
      103,
    )) as SocialSummaryDto
    expect(aliceSummary.followingCount).toBe(1)
    expect(aliceSummary.isSelf).toBe(true)

    const bobFollowers = (await follow(
      store,
      directory,
      alice,
      { action: 'followers', target: 'bob' },
      104,
    )) as SocialListDto
    expect(bobFollowers.items).toEqual([
      { accountId: alice, handle: 'alice', isSelf: true, isFollowing: false },
      { accountId: carol, handle: 'carol', isSelf: false, isFollowing: false },
    ])

    await follow(store, directory, alice, { action: 'unfollow', target: 'bob' }, 105)
    // Repeated unfollow must NOT underflow counters.
    const dupUnfollow = await follow(
      store,
      directory,
      alice,
      { action: 'unfollow', target: 'bob' },
      106,
    )
    expect(dupUnfollow).toEqual({ following: false, followerCount: 1 })

    const afterAlice = (await follow(
      store,
      directory,
      alice,
      { action: 'summary', target: 'alice' },
      107,
    )) as SocialSummaryDto
    expect(afterAlice.followingCount).toBe(0)
  })
})
