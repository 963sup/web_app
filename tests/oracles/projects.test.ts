import { describe, expect, test } from 'vitest'
import type { IssueLookup } from '../../src/modules/issues/ports/issues-issue-access.ports'
import type { OrganizationAccess } from '../../src/modules/organization/ports/organization-access.ports'
import { project } from '../../src/modules/project/application/project-project.commands'
import { projectField } from '../../src/modules/project/application/project-project-field.commands'
import type {
  Project,
  ProjectItem,
} from '../../src/modules/project/domain/project-project.aggregates'
import type { ProjectStore } from '../../src/modules/project/domain/project-project.repositories'
import type { ProjectField } from '../../src/modules/project/domain/project-project-field.aggregates'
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
  const fields = new Map<string, ProjectField>()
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
    fields(projectId) {
      return Promise.resolve([...fields.values()].filter((f) => f.projectId === projectId))
    },
    field(id) {
      return Promise.resolve(fields.get(id))
    },
    saveField(field) {
      fields.set(field.id, field)
    },
    deleteField(id) {
      fields.delete(id)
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
    const replacement: IssueLookup = async (...args) => {
      const issue = await aliceLookup(...args)
      return issue
        ? {
            ...issue,
            repositoryId: repositoryId(crypto.randomUUID()),
            title: 'Different repository',
          }
        : null
    }
    await expect(
      project(
        store,
        seq,
        orgAccess,
        replacement,
        alice,
        { action: 'view', ownerKind: 'organization', ownerId: 'acme', number: 1 },
        401,
      ),
    ).resolves.toMatchObject({
      items: [
        { kind: 'draft' },
        { kind: 'issue', redacted: true, issueRef: null, fieldValues: {} },
      ],
      risk: { visible: 1 },
    })
  })

  test('phase 2: custom fields, non-overlapping iterations, typed values, and redacted fieldValues', async () => {
    const store = memoryProjects()
    const seq = memorySequence()
    const aliceLookup: IssueLookup = (_kind, _owner, repo, num) =>
      Promise.resolve(
        repo === 'secret' && num === 1
          ? {
              id: 'i-1',
              repositoryId: secretRepo,
              number: 1,
              title: 'Secret ERP rollout',
              state: 'open',
            }
          : null,
      )
    const bobLookup: IssueLookup = () => Promise.resolve(null)

    await project(
      store,
      seq,
      orgAccess,
      aliceLookup,
      alice,
      { action: 'create', ownerKind: 'organization', ownerId: 'acme', title: 'ERP 治理' },
      100,
    )
    const linked = (await project(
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
      110,
    )) as { id: string }

    // Create single_select field & reject duplicate name (case-insensitive)
    const priority = (await projectField(
      store,
      orgAccess,
      alice,
      {
        action: 'create',
        ownerKind: 'organization',
        ownerId: 'acme',
        number: 1,
        name: 'Priority',
        kind: 'single_select',
        options: ['High', 'Low'],
      },
      120,
    )) as { field: ProjectField }

    await expect(
      projectField(
        store,
        orgAccess,
        alice,
        {
          action: 'create',
          ownerKind: 'organization',
          ownerId: 'acme',
          number: 1,
          name: 'priority',
          kind: 'text',
        },
        130,
      ),
    ).rejects.toThrow('Duplicate field')

    // Create iteration field & verify [start, start + duration) non-overlapping invariant
    const cycle = (await projectField(
      store,
      orgAccess,
      alice,
      {
        action: 'create',
        ownerKind: 'organization',
        ownerId: 'acme',
        number: 1,
        name: 'Cycle',
        kind: 'iteration',
      },
      140,
    )) as { field: ProjectField }

    const withIter1 = (await projectField(
      store,
      orgAccess,
      alice,
      {
        action: 'addIteration',
        ownerKind: 'organization',
        ownerId: 'acme',
        number: 1,
        fieldId: cycle.field.id,
        iterationTitle: 'Sprint 1',
        startDate: '2026-01-01',
        durationDays: 14,
      },
      150,
    )) as { field: ProjectField }

    // Overlapping date rejected
    await expect(
      projectField(
        store,
        orgAccess,
        alice,
        {
          action: 'addIteration',
          ownerKind: 'organization',
          ownerId: 'acme',
          number: 1,
          fieldId: cycle.field.id,
          iterationTitle: 'Overlap',
          startDate: '2026-01-10',
          durationDays: 7,
        },
        160,
      ),
    ).rejects.toThrow('Iteration overlaps')

    // Boundary-adjacent iteration [Jan 15, Jan 29) allowed
    const withIter2 = (await projectField(
      store,
      orgAccess,
      alice,
      {
        action: 'addIteration',
        ownerKind: 'organization',
        ownerId: 'acme',
        number: 1,
        fieldId: cycle.field.id,
        iterationTitle: 'Sprint 2',
        startDate: '2026-01-15',
        durationDays: 14,
      },
      170,
    )) as { field: ProjectField }
    expect(withIter2.field.iterations).toHaveLength(2)

    // Typed item field value validation
    const highOptionId = priority.field.options[0].id
    await project(
      store,
      seq,
      orgAccess,
      aliceLookup,
      alice,
      {
        action: 'setItemField',
        ownerKind: 'organization',
        ownerId: 'acme',
        number: 1,
        itemId: linked.id,
        fieldId: priority.field.id,
        value: highOptionId,
      },
      180,
    )
    await project(
      store,
      seq,
      orgAccess,
      aliceLookup,
      alice,
      {
        action: 'setItemField',
        ownerKind: 'organization',
        ownerId: 'acme',
        number: 1,
        itemId: linked.id,
        fieldId: cycle.field.id,
        value: withIter1.field.iterations[0].id,
      },
      185,
    )
    await expect(
      project(
        store,
        seq,
        orgAccess,
        aliceLookup,
        alice,
        {
          action: 'setItemField',
          ownerKind: 'organization',
          ownerId: 'acme',
          number: 1,
          itemId: linked.id,
          fieldId: priority.field.id,
          value: 'non-existent-option',
        },
        190,
      ),
    ).rejects.toThrow('Unknown select option')

    // Alice sees populated fieldValues; Bob sees redacted item with empty fieldValues
    const aliceView = (await project(
      store,
      seq,
      orgAccess,
      aliceLookup,
      alice,
      { action: 'view', ownerKind: 'organization', ownerId: 'acme', number: 1 },
      200,
    )) as {
      fields: Array<ProjectField>
      items: Array<{ redacted: boolean; fieldValues: Record<string, unknown> }>
    }
    const bobView = (await project(
      store,
      seq,
      orgAccess,
      bobLookup,
      bob,
      { action: 'view', ownerKind: 'organization', ownerId: 'acme', number: 1 },
      200,
    )) as { items: Array<{ redacted: boolean; fieldValues: Record<string, unknown> }> }

    expect(aliceView.fields).toHaveLength(2)
    expect(aliceView.items[0].fieldValues[priority.field.id]).toBe(highOptionId)
    expect(bobView.items[0].redacted).toBe(true)
    expect(bobView.items[0].fieldValues).toEqual({})
  })
})
