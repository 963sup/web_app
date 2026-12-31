import { expect, test, vi } from 'vitest'
import {
  deliverClosure,
  dispatchManual,
  dispatchRerun,
  executeManual,
  executeRerun,
  manageGrant,
  matchClosure,
  publishWorkflow,
  reconcileRun,
  toggleWorkflow,
} from '../../src/modules/automation/application/automation-workflow.services'
import type { Dispatch } from '../../src/modules/automation/application/automation-workflow.services'
import {
  listWorkflowRevisions,
  listWorkflowsView,
} from '../../src/modules/automation/application/automation-workflow.queries'
import { checkGrant } from '../../src/modules/automation/domain/automation-grant.aggregates'
import type { Grant } from '../../src/modules/automation/domain/automation-grant.aggregates'
import {
  AutomationError,
  checkRun,
} from '../../src/modules/automation/domain/automation-run.aggregates'
import type {
  Run,
  TriggerReceipt,
} from '../../src/modules/automation/domain/automation-run.aggregates'
import { checkWorkflow } from '../../src/modules/automation/domain/automation-workflow.aggregates'
import type {
  Workflow,
  WorkflowRevision,
} from '../../src/modules/automation/domain/automation-workflow.aggregates'
import type { WorkflowStore } from '../../src/modules/automation/domain/automation-workflow.repositories'
import { repositoryId } from '../../src/shared/kernel/repository-id'
import { capabilities } from '../../src/modules/collaboration/domain/collaboration-repository.aggregates'

function createMemoryStore() {
  const flows = new Map<string, Workflow>()
  const revisions = new Map<string, Array<WorkflowRevision>>()
  const grants = new Map<string, Grant>()
  const runs = new Map<string, Run>()
  const receipts = new Map<string, TriggerReceipt>()
  let runSeq = 0

  const store: WorkflowStore = {
    publish: (_, flow) => {
      flows.set(flow.id, flow)
      const list = revisions.get(flow.id) ?? []
      revisions.set(flow.id, [flow.definition, ...list])
    },
    update: (_, flow) => flows.set(flow.id, flow),
    flow: (_, id) => Promise.resolve(flows.get(id)),
    revisions: (_, id) => Promise.resolve(revisions.get(id) ?? []),
    nextRunNumber: () => Promise.resolve(++runSeq),
    subscriptions: (_, milestone) =>
      Promise.resolve(
        [...flows.values()].filter((f) => f.definition.config.milestone === milestone),
      ),
    grant: (_, id) => Promise.resolve(grants.get(id)),
    saveGrant: (_, grant) => grants.set(grant.id, grant),
    run: (_, id) => Promise.resolve(runs.get(id)),
    put: (_, run) => runs.set(run.id, run),
    receipt: (_, key) => Promise.resolve(receipts.get(key)),
    claim: (_, receipt) => receipts.set(receipt.key, receipt),
    audit: vi.fn(),
    names: () =>
      Promise.resolve([...flows.values()].map((f) => ({ id: f.id, name: f.definition.name }))),
    list: () => Promise.resolve({ flows: [...flows.values()], runs: [...runs.values()] }),
  }

  return { store, flows, grants, runs, receipts }
}

// L01–L09: independent Grant, immutable revisions, TriggerReceipts, and pinned execution.
test.each(['queued', 'in_progress'] as const)(
  'pinned Clean Break lifecycle from %s',
  async (state) => {
    const uid = () => crypto.randomUUID()
    const actor = uid()
    const key = repositoryId(uid())
    const milestone = uid()
    const next = uid()
    const { store, flows, grants, runs } = createMemoryStore()

    const repo = {
      owner: actor,
      name: 'repo',
      repositoryId: key,
      permission: 'admin' as const,
      abilities: { ...capabilities(['admin']), createIssue: true },
      approvalScope: 'owner:1',
      canApproveActions: true,
    }
    const yes = () => Promise.resolve(true)
    const clear = { count: 0, outcome: 'clear' as const, number: null }
    const inspect = vi.fn(() => Promise.resolve(clear))
    const milestones = [milestone, next].map((id, i) => ({ id, number: i + 1, title: 'A' }))
    const current = vi
      .fn<() => Promise<'current' | 'expired' | 'missing'>>()
      .mockResolvedValue('current')
    const options = () => Promise.resolve({ milestones, labels: [] })
    const tracking = { options, eligible: yes, current, inspect }

    const getFlow = () => [...flows.values()][0]
    const scope = { kind: 'personal' as const, ownerId: actor, ownerHandle: 'a', name: repo.name }
    const source = { ...scope, repository: key, actor, milestone, at: 1, transition: 1 }
    const makeEvent = async () => (await matchClosure(store, { ...source, event: uid() }, yes))[0]
    const deliver = (dispatch: Dispatch, phase: Parameters<typeof deliverClosure>[2]) =>
      deliverClosure(store, dispatch, phase, 1, () => Promise.resolve(tracking))
    const findRun = (dispatch: Dispatch) =>
      [...runs.values()].find((r) => r.event?.id === dispatch.event)

    const acceptEvent = async () => {
      const dispatch = await makeEvent()
      expect(await deliver(dispatch, 'accept')).toBe(true)
      if (state === 'in_progress') await deliver(dispatch, 'start')
      expect(findRun(dispatch)?.status).toBe(state)
      return dispatch
    }

    const assignees = [actor, uid()]
    const baseConfig = {
      repositoryId: key,
      name: 'A',
      closed: true,
      milestone,
      selected: [] as Array<string>,
      assignees,
    }

    // L01: create -> approve -> repeated approve -> no-op edit
    await publishWorkflow(store, tracking, repo, actor, { ...baseConfig, action: 'create' }, 1)
    const flowId = getFlow().id
    const approve = () =>
      manageGrant(
        store,
        repo,
        actor,
        { action: 'approve', repositoryId: key, id: flowId, generation: getFlow().generation },
        2,
      )

    await expect(approve()).resolves.toEqual({ id: flowId })
    const firstGrantId = getFlow().activeGrantId
    expect(firstGrantId).toBeTruthy()
    await expect(approve()).resolves.toEqual({ id: flowId })
    expect(getFlow().activeGrantId).toBe(firstGrantId)

    // No-op edit (trimmed name, reversed assignees) must not bump revision/generation or revoke grant
    await expect(
      publishWorkflow(
        store,
        tracking,
        repo,
        actor,
        {
          ...baseConfig,
          action: 'edit',
          id: flowId,
          generation: getFlow().generation,
          name: ' A ',
          assignees: [...assignees].reverse(),
        },
        3,
      ),
    ).resolves.toEqual({ id: flowId })

    expect(getFlow()).toMatchObject({
      revision: 1,
      generation: 2,
      activeGrantId: firstGrantId,
    })
    expect(checkWorkflow(getFlow())).toBe(getFlow())
    if (firstGrantId) {
      const grant = grants.get(firstGrantId)
      expect(grant && checkGrant(grant)).toMatchObject({ status: 'active', revision: 1 })
    }

    // Legacy shapes must fail strict validation
    expect(() => checkWorkflow({ ...getFlow(), version: 1 })).toThrow()
    expect(() => checkWorkflow({ ...getFlow(), approval: null })).toThrow()

    // Manual accept + conflict check
    const manualInput = {
      repositoryId: key,
      id: flowId,
      requestId: uid(),
      revision: 1,
    }
    await dispatchManual(store, tracking, repo, actor, manualInput, 4, 'accept')
    const snapshot = runs.get(manualInput.requestId)
    if (!snapshot) throw Error('Missing manual run')
    expect(checkRun(snapshot)).toBe(snapshot)
    expect(snapshot.steps.map((s) => s.id)).toEqual(['inspect', 'track', 'summary'])

    // Conflict replay rejected without mutating existing run
    await expect(
      dispatchManual(store, tracking, repo, actor, { ...manualInput, preview: false }, 5, 'accept'),
    ).resolves.toHaveProperty('error')
    expect(runs.get(manualInput.requestId)).toEqual(snapshot)

    // Corrupt run snapshots rejected (including missing Clean Break v5 number/rerunOf)
    for (const corrupt of [
      { event: null },
      { number: 0 },
      { rerunOf: snapshot.id, attempt: 2 },
      { attempt: 2 },
      { revision: { ...snapshot.revision, generation: 1 } },
      { revision: { ...snapshot.revision, version: 1 } },
    ]) {
      expect(() => checkRun({ ...snapshot, ...corrupt })).toThrow()
    }

    if (state === 'in_progress') {
      await dispatchManual(store, tracking, repo, actor, manualInput, 6, 'start')
    }

    // L03 + L08: disable preserves active Grant and blocks new dispatches while in-flight runs finish
    const first = await acceptEvent()
    const late = await makeEvent()
    await toggleWorkflow(
      store,
      repo,
      actor,
      { repositoryId: key, id: flowId, generation: getFlow().generation, active: false },
      7,
    )
    expect(getFlow().activeGrantId).toBe(firstGrantId)
    expect(grants.get(firstGrantId ?? '')?.status).toBe('active')
    await expect(
      dispatchManual(
        store,
        tracking,
        repo,
        actor,
        { ...manualInput, requestId: uid() },
        8,
        'accept',
      ),
    ).resolves.toHaveProperty('error')
    await expect(
      dispatchManual(store, tracking, repo, actor, manualInput, 8, 'accept'),
    ).resolves.toEqual({ pending: true })

    await deliver(first, 'start')
    await deliver(first, 'finish')
    expect(findRun(first)).toMatchObject({
      conclusion: 'success',
      status: 'completed',
      result: { outcome: 'clear', count: 0, number: null },
    })
    expect(findRun(first)?.steps.every((s) => s.status !== 'pending')).toBe(true)

    // L09: idempotent replay and conflicting receipt rejection
    await expect(deliver(first, 'accept')).resolves.toBe(false)
    await expect(deliver({ ...first, transition: first.transition + 1 }, 'accept')).rejects.toThrow(
      'Invalid receipt',
    )
    expect(inspect).toHaveBeenCalledTimes(1)

    // Re-enable keeps grant active but skips previously delayed unmatched event (L08)
    await toggleWorkflow(
      store,
      repo,
      actor,
      { repositoryId: key, id: flowId, generation: getFlow().generation, active: true },
      9,
    )
    expect(getFlow()).toMatchObject({
      revision: 1,
      generation: 4,
      activeGrantId: firstGrantId,
    })
    expect(await deliver(late, 'accept')).toBe(false)
    expect(runs.size).toBe(2)

    // Expired vs missing milestone freshness classification
    const expired = await acceptEvent()
    const missing = await acceptEvent()
    current.mockResolvedValueOnce('expired').mockResolvedValueOnce('missing')
    await deliver(expired, 'start')
    await deliver(missing, 'start')
    expect(findRun(expired)).toMatchObject({
      conclusion: 'success',
      result: { outcome: 'expired', count: null, number: null },
    })
    expect(findRun(missing)).toMatchObject({
      conclusion: 'failure',
      errorKind: 'terminal',
      result: null,
    })

    // L05: revoke and edit both revoke prior Grant; re-approval mints a NEW Grant UUID
    for (const step of ['revoke', 'edit'] as const) {
      const pinned = await acceptEvent()
      const previousGrantId = getFlow().activeGrantId
      if (step === 'revoke') {
        await manageGrant(
          store,
          repo,
          actor,
          { action: 'revoke', repositoryId: key, id: flowId, generation: getFlow().generation },
          10,
        )
      } else {
        await publishWorkflow(
          store,
          tracking,
          repo,
          actor,
          {
            ...baseConfig,
            action: 'edit',
            id: flowId,
            generation: getFlow().generation,
            name: 'B',
            milestone: next,
            assignees: [],
          },
          10,
        )
      }
      expect(getFlow().activeGrantId).toBeNull()
      expect(grants.get(previousGrantId ?? '')?.status).toBe('revoked')
      await approve()
      expect(getFlow().activeGrantId).not.toBe(previousGrantId)
      expect(await deliver(pinned, 'start')).toBe(false)
      expect(findRun(pinned)).toMatchObject({ conclusion: 'failure', errorKind: 'terminal' })
    }

    // L04: manual run finishes with its pinned revision 1 even after workflow moved to revision 2
    expect(getFlow()).toMatchObject({ revision: 2, generation: 8 })
    await toggleWorkflow(
      store,
      repo,
      actor,
      { repositoryId: key, id: flowId, generation: getFlow().generation, active: false },
      11,
    )
    await dispatchManual(store, tracking, repo, actor, manualInput, 12, 'start')

    const executeLostAfterCommit = () =>
      executeManual(
        manualInput,
        async ({ phase }) => {
          const response = await dispatchManual(
            store,
            tracking,
            repo,
            actor,
            manualInput,
            13,
            phase,
          )
          if (phase === 'finish') throw Error('Lost response')
          return { actor, result: response }
        },
        (apply) => apply(store),
      )

    // Lost response AFTER commit reconciles cleanly to completed/success with zero extra inspection
    await expect(executeLostAfterCommit()).resolves.toEqual({ runId: manualInput.requestId })
    await expect(executeLostAfterCommit()).resolves.toEqual({ runId: manualInput.requestId })
    expect(inspect).toHaveBeenCalledTimes(2)
    expect(inspect).toHaveBeenLastCalledWith(milestone, [], false, assignees)
    expect(runs.get(manualInput.requestId)).toMatchObject({
      status: 'completed',
      conclusion: 'success',
      revision: { name: 'A', revision: 1 },
    })

    // Uncertain error BEFORE commit enters needs_reconciliation and blocks direct retry
    await toggleWorkflow(
      store,
      repo,
      actor,
      { repositoryId: key, id: flowId, generation: getFlow().generation, active: true },
      14,
    )
    const uncertainInput = {
      repositoryId: key,
      id: flowId,
      revision: 2,
      requestId: uid(),
      preview: true,
    }
    await expect(
      executeManual(
        uncertainInput,
        async ({ phase }) => {
          if (phase === 'finish') throw Error('Connection dropped before commit')
          return {
            actor,
            result: await dispatchManual(store, tracking, repo, actor, uncertainInput, 15, phase),
          }
        },
        (apply) => apply(store),
      ),
    ).resolves.toEqual({ runId: uncertainInput.requestId })
    expect(runs.get(uncertainInput.requestId)).toMatchObject({
      status: 'needs_reconciliation',
      conclusion: null,
      errorKind: 'uncertain',
    })
    await expect(
      dispatchManual(store, tracking, repo, actor, uncertainInput, 16, 'accept'),
    ).resolves.toHaveProperty('error')

    // Projection never leaks grantId or scope
    const displaySpy = vi.fn((id: string) => Promise.resolve('User:' + id.slice(0, 4)))
    const view = await listWorkflowsView(store, tracking, repo, actor, displaySpy, yes)
    expect(JSON.stringify(view)).not.toContain('grantId')
    expect(JSON.stringify(view)).not.toContain('owner:1')
    expect(view.flows[0].approvalStatus).toBe('active')
    // Memoized display lookup called once per unique id
    expect(displaySpy.mock.calls.length).toBe(new Set(displaySpy.mock.calls.map(([id]) => id)).size)
  },
)

// L10: retryable errors preserve active status and propagate for retry
test('retryable error does not finalize run as failure', async () => {
  const uid = () => crypto.randomUUID()
  const actor = uid()
  const key = repositoryId(uid())
  const milestone = uid()
  const { store, runs } = createMemoryStore()
  const repo = {
    owner: actor,
    name: 'repo',
    repositoryId: key,
    permission: 'admin' as const,
    abilities: { ...capabilities(['admin']), createIssue: true },
    approvalScope: 'owner:1',
    canApproveActions: true,
  }
  const tracking = {
    options: () =>
      Promise.resolve({ milestones: [{ id: milestone, number: 1, title: 'M' }], labels: [] }),
    eligible: () => Promise.resolve(true),
    current: () => Promise.resolve('current' as const),
    inspect: () => Promise.resolve({ count: 0, outcome: 'clear' as const, number: null }),
  }
  const { id } = (await publishWorkflow(
    store,
    tracking,
    repo,
    actor,
    {
      action: 'create',
      repositoryId: key,
      name: 'Retryable',
      milestone,
      selected: [],
    },
    1,
  )) as { id: string }

  const input = { repositoryId: key, id, revision: 1, requestId: uid(), preview: true }
  await expect(
    executeManual(
      input,
      async ({ phase }) => {
        if (phase === 'finish') throw new AutomationError('retryable', 'contention', 'try again')
        return {
          actor,
          result: await dispatchManual(store, tracking, repo, actor, input, 2, phase),
        }
      },
      (apply) => apply(store),
    ),
  ).rejects.toThrow('try again')

  expect(runs.get(input.requestId)).toMatchObject({
    status: 'in_progress',
    conclusion: null,
    errorKind: null,
  })
})

// L11 & L12: manual reconciliation, rerun lineage on pinned revision, and revision history
test('reconcile resolves uncertain runs and rerun pins original revision without reusing grants', async () => {
  const uid = () => crypto.randomUUID()
  const owner = uid()
  const operator = uid()
  const key = repositoryId(uid())
  const milestone = uid()
  const nextMilestone = uid()
  const { store, flows, runs } = createMemoryStore()
  const repo = {
    owner,
    name: 'repo',
    repositoryId: key,
    permission: 'admin' as const,
    abilities: { ...capabilities(['admin']), createIssue: true },
    approvalScope: 'owner:1',
    canApproveActions: true,
  }
  const readOnlyRepo = {
    ...repo,
    permission: 'read' as const,
    abilities: { ...capabilities(['read']), createIssue: false },
    canApproveActions: false,
  }
  const tracking = {
    options: () =>
      Promise.resolve({
        milestones: [
          { id: milestone, number: 1, title: 'M1' },
          { id: nextMilestone, number: 2, title: 'M2' },
        ],
        labels: ['bug'],
      }),
    eligible: () => Promise.resolve(true),
    current: () => Promise.resolve('current' as const),
    inspect: vi.fn(() => Promise.resolve({ count: 0, outcome: 'clear' as const, number: null })),
  }

  const { id } = (await publishWorkflow(
    store,
    tracking,
    repo,
    owner,
    { action: 'create', repositoryId: key, name: 'V1', milestone, selected: ['bug'] },
    1,
  )) as { id: string }

  // Edit workflow to v2 so we can verify history & pinned rerun
  const flowV1 = flows.get(id)
  if (!flowV1) throw Error('Missing flow')
  await publishWorkflow(
    store,
    tracking,
    repo,
    owner,
    {
      action: 'edit',
      repositoryId: key,
      id,
      generation: flowV1.generation,
      name: 'V2',
      milestone: nextMilestone,
      selected: [],
    },
    2,
  )

  const history = await listWorkflowRevisions(store, key, id, (u) =>
    Promise.resolve('U:' + u.slice(0, 4)),
  )
  expect('revisions' in history && history.revisions.map((r) => [r.revision, r.name])).toEqual([
    [2, 'V2'],
    [1, 'V1'],
  ])

  // Uncertain run on v2
  const uncertainInput = { repositoryId: key, id, revision: 2, requestId: uid(), preview: false }
  await executeManual(
    uncertainInput,
    async ({ phase }) => {
      if (phase === 'finish') throw Error('Timeout after send')
      return {
        actor: owner,
        result: await dispatchManual(store, tracking, repo, owner, uncertainInput, 3, phase),
      }
    },
    (apply) => apply(store),
  )
  const firstRun = runs.get(uncertainInput.requestId)
  if (!firstRun) throw Error('Missing uncertain run')
  expect(firstRun).toMatchObject({ number: 1, status: 'needs_reconciliation', rerunOf: null })

  // Read-only user cannot reconcile; rerun rejected while needs_reconciliation
  await expect(
    reconcileRun(
      store,
      readOnlyRepo,
      operator,
      { repositoryId: key, runId: firstRun.id, resolution: 'confirm_failure' },
      4,
    ),
  ).resolves.toHaveProperty('error')
  await expect(
    dispatchRerun(
      store,
      tracking,
      repo,
      operator,
      { repositoryId: key, sourceRunId: firstRun.id, requestId: uid() },
      4,
      'accept',
    ),
  ).resolves.toHaveProperty('error')

  // Operator confirms failure -> unlocks rerun
  await expect(
    reconcileRun(
      store,
      repo,
      operator,
      {
        repositoryId: key,
        runId: firstRun.id,
        resolution: 'confirm_failure',
        note: '未產生追蹤單',
      },
      5,
    ),
  ).resolves.toEqual({ runId: firstRun.id })
  expect(runs.get(firstRun.id)).toMatchObject({
    status: 'completed',
    conclusion: 'failure',
    errorKind: 'terminal',
    reason: '未產生追蹤單',
  })

  // Second reconcile rejected (already settled)
  await expect(
    reconcileRun(
      store,
      repo,
      operator,
      { repositoryId: key, runId: firstRun.id, resolution: 'confirm_success', issueNumber: 9 },
      6,
    ),
  ).resolves.toHaveProperty('error')

  // Re-run creates Run #2 with attempt 2, rerunOf firstRun.id, attributed to operator
  const rerunInput = { repositoryId: key, sourceRunId: firstRun.id, requestId: uid() }
  await expect(
    executeRerun(
      rerunInput,
      async ({ phase }) => ({
        actor: operator,
        result: await dispatchRerun(store, tracking, repo, operator, rerunInput, 7, phase),
      }),
      (apply) => apply(store),
    ),
  ).resolves.toEqual({ runId: rerunInput.requestId })

  const rerun = runs.get(rerunInput.requestId)
  if (!rerun) throw Error('Missing rerun')
  expect(checkRun(rerun)).toMatchObject({
    number: 2,
    attempt: 2,
    rerunOf: firstRun.id,
    actor: operator,
    status: 'completed',
    conclusion: 'success',
    revision: { revision: 2, name: 'V2' },
  })

  // Re-running a succeeded run is rejected
  await expect(
    dispatchRerun(
      store,
      tracking,
      repo,
      operator,
      { repositoryId: key, sourceRunId: rerun.id, requestId: uid() },
      8,
      'accept',
    ),
  ).resolves.toHaveProperty('error')

  // Manual reconcile confirm_success records existing issue link
  const secondUncertain = { repositoryId: key, id, revision: 2, requestId: uid(), preview: false }
  await executeManual(
    secondUncertain,
    async ({ phase }) => {
      if (phase === 'finish') throw Error('Lost ack')
      return {
        actor: owner,
        result: await dispatchManual(store, tracking, repo, owner, secondUncertain, 9, phase),
      }
    },
    (apply) => apply(store),
  )
  await expect(
    reconcileRun(
      store,
      repo,
      operator,
      {
        repositoryId: key,
        runId: secondUncertain.requestId,
        resolution: 'confirm_success',
        issueNumber: 12,
        note: '確認已建單 #12',
      },
      10,
    ),
  ).resolves.toEqual({ runId: secondUncertain.requestId })
  expect(runs.get(secondUncertain.requestId)).toMatchObject({
    number: 3,
    status: 'completed',
    conclusion: 'success',
    result: { outcome: 'existing', count: 1, number: 12 },
  })
})
