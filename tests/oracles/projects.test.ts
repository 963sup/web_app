import { describe, expect, test } from 'vitest'
import { project } from '../../src/contexts/projects/application/project.command'
import type { Project, ProjectItem } from '../../src/contexts/projects/domain/project.aggregate'
import type { ProjectStore } from '../../src/contexts/projects/domain/project.repository'
import type { IssueLookup } from '../../src/contexts/issues/contracts/issue-access.query.contract'
import type { OrganizationAccess } from '../../src/contexts/organization/contracts/access.query.contract'
import type { SequenceStore } from '../../src/platform/execution/sequence.contract'
import { repositoryId } from '../../src/shared/kernel/repository-id'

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

function memoryProjects(): ProjectStore {
  const projects = new Map<string, Project>()
  const items = new Map<string, ProjectItem>()
  return {
    list(ownerKind, ownerId) {
      return Promise.resolve(
        [...projects.values()].filter((p) => p.ownerKind === ownerKind && p.ownerId === ownerId),
      )
    },
    byNumber(ownerKind, ownerId, num) {
      return Promise.resolve(
        [...projects.values()].find(
          (p) => p.ownerKind === ownerKind && p.ownerId === ownerId && p.number === num,
        ),
      )
    },
    save(record) {
      projects.set(record.id, record)
    },
    items(projectId) {
      return Promise.resolve([...items.values()].filter((i) => i.projectId === projectId))
    },
    item(id) {
      return Promise.resolve(items.get(id))
    },
    saveItem(item) {
      items.set(item.id, item)
    },
    deleteItem(id) {
      items.delete(id)
    },
  }
}

const alice = '33333333-3333-4333-8333-333333333333'
const bob = '44444444-4444-4444-8444-444444444444'
const secretRepo = repositoryId('55555555-5555-4555-8555-555555555555')

const orgAccess: OrganizationAccess = {
  scope: (raw) => raw.toLowerCase(),
  role(org, userId) {
    if (org !== 'acme') return Promise.resolve(null)
    if (userId === alice) return Promise.resolve('owner')
    if (userId === bob) return Promise.resolve('member')
    return Promise.resolve(null)
  },
  membership() {
    return Promise.resolve(null)
  },
  organizations() {
    return Promise.resolve(['acme'])
  },
  teams() {
    return Promise.resolve([])
  },
  team() {
    return Promise.resolve(null)
  },
}

describe('owner-scoped projects & dual-authorization oracle', () => {
  test('projects increment #1, #2 per owner and redact linked issues when viewer lacks repo access', async () => {
    const store = memoryProjects()
    const seq = memorySequence()

    const aliceLookup: IssueLookup = (_kind, _owner, repo, num) =>
      Promise.resolve(
        repo === 'secret' && num === 1
          ? {
              id: 'i-1',
              repositoryId: secretRepo,
              number: 1,
              title: 'Confidential audit',
              state: 'open',
            }
          : null,
      )

    const bobLookup: IssueLookup = () => Promise.resolve(null)

    const p1 = (await project(
      store,
      seq,
      orgAccess,
      aliceLookup,
      alice,
      { action: 'create', ownerKind: 'organization', ownerId: 'acme', title: 'Q1 Roadmap' },
      100,
    )) as { number: number }
    const p2 = (await project(
      store,
      seq,
      orgAccess,
      aliceLookup,
      alice,
      { action: 'create', ownerKind: 'organization', ownerId: 'acme', title: 'Q2 Roadmap' },
      200,
    )) as { number: number }
    expect([p1.number, p2.number]).toEqual([1, 2])

    const draft = (await project(
      store,
      seq,
      orgAccess,
      aliceLookup,
      alice,
      {
        action: 'addDraft',
        ownerKind: 'organization',
        ownerId: 'acme',
        number: 1,
        title: 'Kickoff',
      },
      250,
    )) as { id: string }

    await project(
      store,
      seq,
      orgAccess,
      aliceLookup,
      alice,
      {
        action: 'moveItem',
        ownerKind: 'organization',
        ownerId: 'acme',
        number: 1,
        itemId: draft.id,
        status: 'in_progress',
      },
      260,
    )

    // Alice links secret repo issue #1
    await project(
      store,
      seq,
      orgAccess,
      aliceLookup,
      alice,
      {
        action: 'addIssue',
        ownerKind: 'organization',
        ownerId: 'acme',
        number: 1,
        issueOwnerKind: 'organization',
        issueOwnerId: 'acme',
        issueOwnerHandle: 'acme',
        issueRepo: 'secret',
        issueNumber: 1,
      },
      300,
    )

    // Linking the same issue twice is rejected
    await expect(
      project(
        store,
        seq,
        orgAccess,
        aliceLookup,
        alice,
        {
          action: 'addIssue',
          ownerKind: 'organization',
          ownerId: 'acme',
          number: 1,
          issueOwnerKind: 'organization',
          issueOwnerId: 'acme',
          issueOwnerHandle: 'acme',
          issueRepo: 'secret',
          issueNumber: 1,
        },
        310,
      ),
    ).rejects.toThrow('Already linked')

    // Close and reopen project
    const closed = (await project(
      store,
      seq,
      orgAccess,
      aliceLookup,
      alice,
      {
        action: 'state',
        ownerKind: 'organization',
        ownerId: 'acme',
        number: 1,
        state: 'closed',
      },
      320,
    )) as { closed: boolean }
    expect(closed.closed).toBe(true)

    // Bob cannot link an issue from a repo he cannot read
    await expect(
      project(
        store,
        seq,
        orgAccess,
        bobLookup,
        bob,
        {
          action: 'addIssue',
          ownerKind: 'organization',
          ownerId: 'acme',
          number: 1,
          issueOwnerKind: 'organization',
          issueOwnerId: 'acme',
          issueOwnerHandle: 'acme',
          issueRepo: 'secret',
          issueNumber: 1,
        },
        350,
      ),
    ).rejects.toThrow('Denied')

    // Alice sees live linked issue title; Bob sees redacted placeholder without leaking title
    const aliceView = (await project(
      store,
      seq,
      orgAccess,
      aliceLookup,
      alice,
      { action: 'view', ownerKind: 'organization', ownerId: 'acme', number: 1 },
      400,
    )) as { items: Array<{ kind: string; title: string; status: string; redacted: boolean }> }

    const bobView = (await project(
      store,
      seq,
      orgAccess,
      bobLookup,
      bob,
      { action: 'view', ownerKind: 'organization', ownerId: 'acme', number: 1 },
      400,
    )) as {
      items: Array<{
        kind: string
        title: string
        status: string
        redacted: boolean
        issueRef: unknown
      }>
    }

    expect(aliceView.items).toEqual([
      expect.objectContaining({
        kind: 'draft',
        title: 'Kickoff',
        status: 'in_progress',
        redacted: false,
      }),
      expect.objectContaining({
        kind: 'issue',
        title: 'Confidential audit',
        status: 'todo',
        redacted: false,
      }),
    ])
    expect(bobView.items[1]).toMatchObject({
      kind: 'issue',
      redacted: true,
      issueRef: null,
    })
    expect(bobView.items[1].title).not.toContain('Confidential')
  })
})
