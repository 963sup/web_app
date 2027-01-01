import { describe, expect, test } from 'vitest'
import { handleIssueActivityForAchievements } from '../../src/modules/achievements/application/achievements-award.event-handlers'
import { listAccountAchievements } from '../../src/modules/achievements/application/achievements-grant.queries'
import { QUICKDRAW_WINDOW_MS } from '../../src/modules/achievements/domain/achievements-catalog.specifications'
import type {
  AchievementGrant,
  AchievementReceipt,
} from '../../src/modules/achievements/domain/achievements-grant.aggregates'
import type { AchievementStore } from '../../src/modules/achievements/domain/achievements-grant.repositories'
import type { UserDirectoryPort } from '../../src/modules/identity/ports/identity-directory.ports'
import type { IssueActivityEvent } from '../../src/modules/issues/domain/issues-issue-activity.events'
import { repositoryId } from '../../src/shared/kernel/repository-id'

const alice = '11111111-1111-4111-8111-111111111111'
const repoA = repositoryId('22222222-2222-4222-8222-222222222222')

function memoryAchievementStore(): AchievementStore {
  const grants = new Map<string, AchievementGrant>()
  const receipts = new Map<string, AchievementReceipt>()
  return {
    getGrant: (key) => Promise.resolve(grants.get(key)),
    listGrantsByAccount: (accountId) =>
      Promise.resolve([...grants.values()].filter((grant) => grant.accountId === accountId)),
    saveGrant: (grant) => {
      grants.set(grant.key, grant)
    },
    getReceipt: (key) => Promise.resolve(receipts.get(key)),
    saveReceipt: (receipt) => {
      receipts.set(receipt.key, receipt)
    },
  }
}

const directory: UserDirectoryPort = {
  displayUser: () => Promise.resolve('@alice'),
  resolveOwner: (raw) =>
    raw === 'alice'
      ? Promise.resolve({ kind: 'personal', targetId: alice, slug: 'alice' })
      : Promise.reject(Error('Not found')),
  resolveUserTarget: () => Promise.resolve(''),
  resolveMentions: () => Promise.resolve([]),
}

function makeCloseEvent(
  issueNumber: number,
  createdAt: number,
  occurredAt: number,
  eventId: string = crypto.randomUUID(),
): IssueActivityEvent {
  return {
    eventId,
    type: 'issues.state-changed',
    repositoryId: repoA,
    ownerKind: 'personal',
    ownerId: alice,
    ownerHandle: 'alice',
    repoName: 'alpha',
    issueNumber,
    title: 'Issue #' + issueNumber,
    actor: alice,
    assignees: [],
    mentionedAccountIds: [],
    participantIds: [alice],
    summary: '關閉了議題 #' + issueNumber,
    occurredAt,
    previousState: 'open',
    issueState: 'closed',
    issueCreatedAt: createdAt,
  }
}

describe('achievements oracle', () => {
  test('quickdraw honors exact inclusive five-minute boundary', async () => {
    const storeTooSlow = memoryAchievementStore()
    const base = Date.UTC(2026, 7, 12, 10, 0, 0)

    await handleIssueActivityForAchievements(
      storeTooSlow,
      makeCloseEvent(1, base, base + QUICKDRAW_WINDOW_MS + 1),
      base + QUICKDRAW_WINDOW_MS + 1,
    )
    const slowList = await listAccountAchievements(storeTooSlow, directory, 'alice')
    expect(slowList.badges.some((b) => b.slug === 'quickdraw')).toBe(false)

    const storeExact = memoryAchievementStore()
    await handleIssueActivityForAchievements(
      storeExact,
      makeCloseEvent(1, base, base + QUICKDRAW_WINDOW_MS),
      base + QUICKDRAW_WINDOW_MS,
    )
    const exactList = await listAccountAchievements(storeExact, directory, 'alice')
    expect(exactList.badges).toEqual([
      expect.objectContaining({
        slug: 'quickdraw',
        tier: 1,
        progress: 1,
        unlockedAt: base + QUICKDRAW_WINDOW_MS,
      }),
    ])
  })

  test('deduplicates replayed events and issue reopen-reclose farming', async () => {
    const store = memoryAchievementStore()
    const base = Date.UTC(2026, 7, 12, 10, 0, 0)
    const firstEvent = makeCloseEvent(1, base, base + 600_000, 'ev-1')

    await handleIssueActivityForAchievements(store, firstEvent, base + 600_000)
    // Exact replay
    await handleIssueActivityForAchievements(store, firstEvent, base + 610_000)
    // Different eventId for the same reopened/reclosed issue
    await handleIssueActivityForAchievements(
      store,
      makeCloseEvent(1, base, base + 620_000, 'ev-2'),
      base + 620_000,
    )

    // Still progress=1 (locked because tier 1 threshold is 2)
    const afterOne = await listAccountAchievements(store, directory, 'alice')
    expect(afterOne.badges).toEqual([])

    // Distinct second issue unlocks tier 1 without regressing on further closes
    await handleIssueActivityForAchievements(
      store,
      makeCloseEvent(2, base, base + 700_000, 'ev-3'),
      base + 700_000,
    )
    const afterTwo = await listAccountAchievements(store, directory, 'alice')
    expect(afterTwo.badges).toHaveLength(1)
    expect(afterTwo.badges[0]).toMatchObject({
      slug: 'issue-closer',
      tier: 1,
      progress: 2,
      unlockedAt: base + 700_000,
    })
    expect(afterTwo.badges[0]?.milestones.map((m) => m.reached)).toEqual([true, false, false])
  })
})
