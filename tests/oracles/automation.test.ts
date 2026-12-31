import { expect, test, vi } from 'vitest'
import {
  deliverClosure,
  executeManual,
  matchClosure,
  workflows,
} from '../../src/modules/automation/application/automation-workflow.services'
import type { Dispatch } from '../../src/modules/automation/application/automation-workflow.services'
import { checkRun } from '../../src/modules/automation/domain/automation-workflow.aggregates'
import type {
  Run,
  Workflow,
} from '../../src/modules/automation/domain/automation-workflow.aggregates'
import type { WorkflowStore } from '../../src/modules/automation/domain/automation-workflow.repositories'
import { repositoryId } from '../../src/shared/kernel/repository-id'
import { capabilities } from '../../src/modules/collaboration/domain/collaboration-repository.aggregates'

// Admission, pinned definitions and revocable grants have independent lifetimes.
test.each(['queued', 'in_progress'])('pinned execution from %s', async (state) => {
  const uid = () => crypto.randomUUID(),
    actor = uid(),
    key = repositoryId(uid()),
    milestone = uid(),
    next = uid()
  let flow: Workflow | undefined
  const runs = new Map<string, Run>(),
    receipts = new Map<string, string>()
  const save = (_: string, f: Workflow) => {
    flow = f
  }
  const store: WorkflowStore = {
    publish: save,
    update: save,
    flow: () => Promise.resolve(flow),
    subscriptions: () => Promise.resolve(flow ? [flow] : []),
    run: (_, id) => Promise.resolve(runs.get(id)),
    put: (_, r) => runs.set(r.id, r),
    receipt: (_, id) => Promise.resolve(receipts.get(id)),
    claim: (_, id, r) => receipts.set(id, r),
    audit: vi.fn(),
    names: vi.fn(),
    list: vi.fn(),
  }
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
  const execute = workflows.bind(null, store, tracking, repo, actor)
  const command = (
    input: Parameters<typeof execute>[0],
    phase: Parameters<typeof execute>[3] = 'accept',
  ) => {
    const target = { repositoryId: key, id: flow?.id, generation: flow?.generation }
    return execute({ ...target, ...input }, 1, vi.fn(), phase, vi.fn(), yes)
  }
  const scope = { kind: 'personal' as const, ownerId: actor, ownerHandle: 'a', name: repo.name }
  const source = { ...scope, repository: key, actor, milestone, at: 1, transition: 1 }
  const event = async () => (await matchClosure(store, { ...source, event: uid() }, yes))[0]
  const deliver = (e: Dispatch, phase: Parameters<typeof deliverClosure>[2]) =>
    deliverClosure(store, e, phase, 1, () => Promise.resolve(tracking))
  const result = (e: Dispatch) => [...runs.values()].find((r) => r.event?.id === e.event)
  const accept = async () => {
    const e = await event()
    expect(await deliver(e, 'accept')).toBe(true)
    if (state === 'in_progress') await deliver(e, 'start')
    expect(result(e)?.status).toBe(state)
    return e
  }
  const assignees = [actor, uid()],
    config = { name: 'A', closed: true, milestone, selected: [], assignees }
  await command({ ...config, action: 'create' })
  const approve = () => expect(command({ action: 'approve' })).resolves.toEqual({ id: flow?.id })
  await approve()
  await approve()
  const same = { ...config, action: 'edit', name: ' A ', assignees: [...assignees].reverse() }
  await expect(command(same)).resolves.toEqual({ id: flow?.id })
  expect(flow).toMatchObject({ revision: 1, generation: 2, approval: { grant: 2 } })
  const manual = { action: 'run', requestId: uid(), revision: 1 }
  await command(manual)
  const snapshot = runs.get(manual.requestId)
  if (!snapshot) throw Error('Missing manual run')
  expect(checkRun(snapshot)).toBe(snapshot)
  await expect(command({ ...manual, preview: false })).resolves.toHaveProperty('error')
  expect(runs.get(manual.requestId)).toEqual(snapshot)

  for (const corrupt of [
    { event: null },
    { flow: { ...snapshot.flow, generation: 1 } },
    { flow: { ...snapshot.flow, version: 1 } },
  ]) {
    expect(() => checkRun({ ...snapshot, ...corrupt } as Run)).toThrow()
  }
  if (state === 'in_progress') await command(manual, 'start')
  const first = await accept(),
    late = await event()
  const disable = () => command({ action: 'toggle', active: false })
  await disable()
  const rejectNew = () =>
    expect(command({ ...manual, requestId: uid() })).resolves.toHaveProperty('error')
  await rejectNew()
  await expect(command(manual)).resolves.toEqual({ pending: true })
  await deliver(first, 'start')
  await deliver(first, 'finish')
  expect(result(first)?.conclusion).toBe('success')
  await expect(deliver(first, 'accept')).resolves.toBe(false)
  await expect(deliver({ ...first, transition: first.transition + 1 }, 'accept')).rejects.toThrow(
    'Invalid receipt',
  )

  expect(inspect).toHaveBeenCalledTimes(1)
  await command({ action: 'toggle', active: true })
  expect(flow).toMatchObject({ revision: 1, generation: 4, approval: { grant: 2 } })
  expect(await deliver(late, 'accept')).toBe(false)
  expect(runs.size).toBe(2)
  const expired = await accept(),
    missing = await accept()
  current.mockResolvedValueOnce('expired').mockResolvedValueOnce('missing')
  await deliver(expired, 'start')
  await deliver(missing, 'start')
  expect(result(expired)).toMatchObject({
    conclusion: 'success',
    result: { outcome: 'expired', count: null },
  })
  expect(result(missing)).toMatchObject({ conclusion: 'failure', result: null })
  for (const change of [
    { action: 'revoke' },
    { ...config, action: 'edit', name: 'B', milestone: next, assignees: [] },
  ]) {
    const pinned = await accept()
    await command(change)
    expect(flow?.approval).toBeNull()
    await approve()
    expect(await deliver(pinned, 'start')).toBe(false)
    expect(result(pinned)?.conclusion).toBe('failure')
  }
  expect(flow).toMatchObject({ revision: 2, generation: 8, approval: { grant: 8 } })
  await rejectNew()
  await disable()
  expect(flow?.enabled).toBe(false)
  expect(runs.get(manual.requestId)?.status).toBe(state)
  await command(manual, 'start')
  // Simulate a lost response after the final commit. Reconcile without another inspection.
  const executeLost = () =>
    executeManual(
      { ...manual, id: flow?.id, repositoryId: key },
      async ({ phase }) => {
        const response = await command(manual, phase)
        if (phase === 'finish') throw Error('Lost response')
        return { actor, result: response }
      },
      (apply) => apply(store),
    )
  await expect(executeLost()).resolves.toEqual({ runId: manual.requestId })
  await expect(executeLost()).resolves.toEqual({ runId: manual.requestId })
  expect(inspect).toHaveBeenCalledTimes(2)
  expect(inspect).toHaveBeenLastCalledWith(milestone, [], false, assignees)
  expect(runs.get(manual.requestId)).toMatchObject({
    conclusion: 'success',
    flow: { name: 'A', revision: 1 },
  })
})
