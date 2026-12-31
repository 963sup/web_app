import type { ActionsView } from './automation-workspace.dtos'
import type { AnyRepositoryAccess } from '../../collaboration/ports/collaboration-repository-access.ports'
import type { MilestoneTracking } from '../../issues/ports/issues-milestone-tracking.ports'
import type { WorkflowStore } from '../domain/automation-workflow.repositories'
import { checkFlow, definition, sameDefinition } from '../domain/automation-workflow.aggregates'
import type { Run, Workflow } from '../domain/automation-workflow.aggregates'
import { uuidV4 } from '../../../shared/primitives/values'

type Input = {
  closed?: boolean
  assignees?: ReadonlyArray<string>
  term?: string
  action?: string
  id?: string
  name?: string
  generation?: number
  revision?: number
  milestone?: string
  selected?: Array<string>
  preview?: boolean
  requestId?: string
  active?: boolean
  repositoryId?: string
}
export type WorkflowPhase = 'accept' | 'start' | 'finish'
type Step = 'inspect' | 'track'
export type ManualAttempt = Readonly<{
  phase: WorkflowPhase
  actor?: string
  report: (step: Step) => void
}>

export function pending(value: unknown) {
  return !!value && typeof value === 'object' && 'pending' in value && value.pending === true
}

function matchesManual(run: Run, actor: string, input: Input) {
  return (
    !run.event &&
    run.actor === actor &&
    run.flow.id === input.id &&
    run.flow.revision === input.revision &&
    run.preview === (input.preview === undefined ? true : input.preview)
  )
}

export async function executeManual<T>(
  input: Input,
  transact: (attempt: ManualAttempt) => Promise<{ actor: string; result: T }>,
  reconcile: (
    apply: (store: WorkflowStore) => Promise<{ runId: string }>,
  ) => Promise<{ runId: string }>,
) {
  let step: Step = 'inspect'
  const report = (value: Step) => {
    step = value
  }
  const { actor, result: first } = await transact({ phase: 'accept', report })
  if (!pending(first)) return first
  if (!actor) throw Error('Denied')
  const key = input.repositoryId
  const request = uuidV4(input.requestId ?? '')
  if (!key) throw Error('Denied')
  try {
    const { result: started } = await transact({ phase: 'start', actor, report })
    if (!pending(started)) return started
    return (await transact({ phase: 'finish', actor, report })).result
  } catch {
    // A lost commit response must never turn a completed run into a failure.
    const now = Date.now()
    return reconcile(async (store) => {
      const run = await store.run(key, request)
      if (!run || !matchesManual(run, actor, input)) throw Error('Denied')
      if (run.status !== 'completed') {
        const failure = step
        store.put(key, {
          ...run,
          status: 'completed',
          ended: now,
          conclusion: 'failure',
          failure,
          reason: failure === 'track' ? '請確認負責人資格及寫入權限' : '請確認版本、權限與來源',
        })
        store.audit(
          key,
          actor,
          'failed:' + failure,
          now,
          { id: run.flow.id, revision: run.flow.revision, generation: run.generation },
          run.id,
        )
      }
      return { runId: run.id }
    })
  }
}

export async function executeClosure(transact: (phase: WorkflowPhase) => Promise<boolean>) {
  for (const phase of ['accept', 'start', 'finish'] as const) {
    if (!(await transact(phase))) return
  }
}

export async function workflows(
  store: WorkflowStore,
  tracking: MilestoneTracking,
  repo: Awaited<ReturnType<AnyRepositoryAccess>>,
  actor: string,
  input: Input,
  now: number,
  display: (id: string) => Promise<string>,
  phase: WorkflowPhase,
  resolve: (term: string) => Promise<string>,
  authorized: (by: string, scope: string) => Promise<boolean>,
) {
  const key = repo.repositoryId,
    canWrite = !repo.archived && repo.abilities.write
  const { action } = input
  if (action === 'names') return { flows: await store.names(key) }
  if (action === 'list') {
    const [{ flows, runs }, options] = await Promise.all([store.list(key), tracking.options()])
    const people = new Map(
      await Promise.all(
        [...new Set(runs.map((r) => r.actor))].map(async (id) => [id, await display(id)] as const),
      ),
    )
    const assignees = (f: Run['flow']) =>
      Promise.all(f.assignees.map(async (id) => ({ id, label: await display(id) })))
    const project = async (f: Workflow) => {
      const { approval, ...rest } = f
      const approved = !!approval && approval.scope === repo.approvalScope
      const approvalAction: ActionsView['flows'][number]['approvalAction'] =
        canWrite && repo.canApproveActions && repo.approvalScope && f.closed
          ? approved
            ? 'revoke'
            : f.enabled
              ? 'approve'
              : null
          : null
      return {
        ...rest,
        needsApproval: !!approval && approval.scope !== repo.approvalScope,
        approved,
        approvalAction,
        canRun: canWrite && f.enabled,
        nextEnabled: canWrite ? !f.enabled : null,
        blocked: approved && !(await authorized(approval.by, approval.scope)),
        approver: approval ? await display(approval.by) : null,
        people: await assignees(f),
      }
    }
    return {
      repositoryId: key,
      canWrite,
      archived: !!repo.archived,
      flows: await Promise.all(flows.map((f) => project(f))),
      ...options,
      runs: await Promise.all(
        runs.map(async ({ event, ...r }) => ({
          ...r,
          event: event ? { id: event.id, transition: event.transition, at: event.at } : undefined,
          flow: {
            ...r.flow,
            people: await assignees(r.flow),
            approver: event ? await display(event.approval.by) : null,
          },
          canResume: canWrite && !event && r.actor === actor && r.status !== 'completed',
          actor: people.get(r.actor) === r.actor ? '使用者' : (people.get(r.actor) ?? '使用者'),
        })),
      ),
    } satisfies ActionsView
  }
  function reject(message: string) {
    store.audit(key, actor, 'rejected:' + message, now)
    return { error: message }
  }
  const preview = input.preview === undefined ? true : input.preview
  if (input.repositoryId !== key || (!canWrite && action !== 'run'))
    return reject('沒有寫入權限或儲存庫已封存')
  if (action === 'candidate' && typeof input.term === 'string') {
    try {
      const user = await resolve(input.term.trim().replace(/^@/, ''))
      if (await tracking.eligible(user)) return { person: { id: user, label: await display(user) } }
    } catch {
      return { error: '找不到合資格的使用者' }
    }
    return { error: '找不到合資格的使用者' }
  }
  if (!['approve', 'revoke', 'create', 'edit', 'toggle', 'run'].includes(action ?? ''))
    return reject('不支援的操作')
  const id = action === 'create' ? crypto.randomUUID() : uuidV4(input.id ?? '')
  const request = action === 'run' ? uuidV4(input.requestId ?? '') : null
  if (request) {
    const old = await store.run(key, request)
    if (old) {
      if (!matchesManual(old, actor, input)) return reject('請求識別衝突')
      if (old.status === 'completed') return { runId: request }
      const target = { id, revision: old.flow.revision, generation: old.generation }
      if (!canWrite) {
        store.put(key, {
          ...old,
          status: 'completed',
          ended: now,
          conclusion: 'failure',
          failure: 'inspect',
          reason: '沒有寫入權限或儲存庫已封存',
        })
        store.audit(key, actor, 'failed:permission', now, target, request)
        return { error: '沒有寫入權限或儲存庫已封存' }
      }
      if (phase === 'accept') return { pending: true }
      if (phase === 'start') {
        if (old.status === 'queued') store.put(key, { ...old, status: 'in_progress' })
        return { pending: true }
      }
      if (old.status !== 'in_progress') return reject('執行狀態已變更')
      const invalid =
        old.preview &&
        (await Promise.all(old.flow.assignees.map((x) => tracking.eligible(x)))).includes(false)
      const result = await tracking.inspect(
        old.flow.milestone,
        old.flow.labels,
        !old.preview,
        old.flow.assignees,
      )
      store.audit(key, actor, 'inspect:success', now, target, request)
      store.audit(
        key,
        actor,
        'track:' + (old.preview ? 'preview' : result.outcome),
        now,
        target,
        request,
        result.number,
      )
      store.put(key, {
        ...old,
        ...(invalid ? { reason: '有負責人已失去資格' } : {}),
        status: 'completed',
        ended: now,
        result,
        conclusion: 'success',
      })
      store.audit(key, actor, 'summary:' + result.outcome, now, target, request, result.number)
      return { runId: request }
    }
    if (!canWrite) return reject('沒有寫入權限或儲存庫已封存')
    if (phase !== 'accept' || typeof preview !== 'boolean') return reject('無效執行參數')
  }
  const current = action === 'create' ? undefined : await store.flow(key, id)
  if (
    action !== 'create' &&
    (!current ||
      (request ? current.revision !== input.revision : current.generation !== input.generation))
  )
    return reject('版本已變更，請重新載入')
  if (request && current) {
    if (!current.enabled) return reject('工作流程已停用')
    const run: Run = {
      id: request,
      flow: definition(current),
      generation: current.generation,
      actor,
      preview,
      started: now,
      attempt: 1,
      ended: null,
      status: 'queued',
      result: null,
      failure: null,
      conclusion: null,
    }
    store.put(key, run)
    store.audit(key, actor, 'dispatch', now, current, request)
    return { pending: true }
  }
  if (current && (action === 'toggle' || action === 'approve' || action === 'revoke')) {
    const generation = current.generation + 1
    let updated: Workflow
    if (action === 'toggle') {
      if (typeof input.active !== 'boolean') return reject('無效狀態')
      if (input.active === current.enabled) return { id }
      updated = { ...current, enabled: input.active, generation }
    } else {
      const scope = repo.approvalScope
      if (
        !repo.canApproveActions ||
        !scope ||
        !current.closed ||
        (action === 'approve' && !current.enabled)
      )
        return reject('無法批准或撤銷自動寫入')
      if (
        action === 'revoke'
          ? !current.approval
          : current.approval?.by === actor && current.approval.scope === scope
      )
        return { id }
      updated = {
        ...current,
        generation,
        approval:
          action === 'approve'
            ? { by: actor, scope, revision: current.revision, grant: generation }
            : null,
      }
    }
    store.update(key, updated)
    store.audit(
      key,
      actor,
      action === 'toggle' ? (updated.enabled ? 'enable' : 'disable') : action,
      now,
      {
        id,
        revision: updated.revision,
        generation,
        grant: updated.approval?.grant ?? current.approval?.grant,
      },
    )
    return { id }
  }
  const options = await tracking.options()
  const ms = options.milestones.find((x) => x.id === input.milestone)
  const labels = input.selected
  if (
    !ms ||
    typeof input.name !== 'string' ||
    !input.name.trim() ||
    input.name.length > 120 ||
    !Array.isArray(labels) ||
    labels.length > 10 ||
    new Set(labels).size !== labels.length ||
    labels.some((x) => !options.labels.includes(x))
  )
    return reject('請確認名稱、里程碑及標籤')
  if (
    (input.closed !== undefined && typeof input.closed !== 'boolean') ||
    (input.assignees !== undefined && !Array.isArray(input.assignees))
  )
    return reject('無效設定')
  const assignees = [...new Set(input.assignees ?? [])]
  if (
    assignees.length > 10 ||
    assignees.some((x) => typeof x !== 'string') ||
    (await Promise.all(assignees.map((x) => tracking.eligible(x)))).includes(false)
  )
    return reject('最多選擇 10 位合資格的負責人')
  const f = checkFlow({
    closed: input.closed === true,
    assignees,
    approval: null,
    id,
    name: input.name.trim(),
    revision: (current?.revision ?? 0) + 1,
    generation: (current?.generation ?? 0) + 1,
    enabled: current?.enabled ?? true,
    milestone: ms.id,
    target: '#' + ms.number + ' ' + ms.title,
    labels,
    template: 'milestone@1',
  })
  if (current && sameDefinition(current, f)) return { id }
  store.publish(key, f)
  store.audit(key, actor, current ? 'edit' : 'create', now, {
    id,
    revision: f.revision,
    generation: f.generation,
    grant: current?.approval?.grant,
  })
  return { id }
}

export type Closure = {
  event: string
  repository: string
  milestone: string
  transition: number
  actor: string
  at: number
  kind: 'personal' | 'organization'
  ownerId: string
  ownerHandle: string
  name: string
}
export type Dispatch = Closure & {
  workflow: string
  revision: number
  generation: number
  grant: number
}

export async function matchClosure(
  store: WorkflowStore,
  event: Closure,
  authorized: (by: string, scope: string) => Promise<boolean>,
) {
  const matches: Array<Dispatch> = []
  for (const flow of await store.subscriptions(event.repository, event.milestone)) {
    if (
      flow.enabled &&
      flow.closed &&
      flow.approval &&
      (await authorized(flow.approval.by, flow.approval.scope))
    ) {
      matches.push({
        ...event,
        workflow: flow.id,
        revision: flow.revision,
        generation: flow.generation,
        grant: flow.approval.grant,
      })
    }
  }
  return matches
}

export async function deliverClosure(
  store: WorkflowStore,
  e: Dispatch,
  phase: WorkflowPhase,
  now: number,
  resolve: (by: string, scope: string) => Promise<MilestoneTracking | null>,
) {
  const key = e.repository,
    id = uuidV4(e.workflow),
    receipt = uuidV4(e.event) + '_' + id
  if (
    !Number.isSafeInteger(e.generation) ||
    !Number.isSafeInteger(e.grant) ||
    !Number.isSafeInteger(e.revision) ||
    e.revision < 1 ||
    e.grant <= e.revision ||
    e.generation < e.grant
  )
    throw Error('Invalid dispatch')
  const prior = await store.receipt(key, receipt)
  const run = prior ? await store.run(key, prior) : undefined
  if (
    run &&
    (run.event?.id !== e.event ||
      run.event.transition !== e.transition ||
      run.event.at !== e.at ||
      run.event.approval.grant !== e.grant ||
      run.generation !== e.generation ||
      run.flow.milestone !== e.milestone ||
      run.flow.id !== id ||
      run.flow.revision !== e.revision ||
      run.actor !== e.actor)
  )
    throw Error('Invalid receipt')
  if (prior && !run) throw Error('Missing run')
  if (run?.status === 'completed') return false
  const flow = await store.flow(key, id)
  const audit = (action: string, r?: string, number?: number | null) =>
    store.audit(
      key,
      e.actor,
      action,
      now,
      { id, revision: e.revision, generation: e.generation, grant: e.grant },
      r,
      number,
      e.event,
    )
  function stop(reason: string, stale = false) {
    if (run)
      store.put(key, {
        ...run,
        status: 'completed',
        ended: now,
        conclusion: stale ? 'success' : 'failure',
        failure: stale ? null : 'inspect',
        result: stale ? { outcome: 'expired', count: null, number: null } : null,
        reason,
      })
    audit((run && !stale ? 'failed:' : 'skipped:') + reason, run?.id)
    return false
  }
  if (
    !flow ||
    (!run && (!flow.enabled || flow.generation !== e.generation)) ||
    !flow.closed ||
    !flow.approval ||
    flow.approval.grant !== e.grant ||
    flow.revision !== e.revision ||
    flow.milestone !== e.milestone
  )
    return stop('版本或授權已變更')
  const approval = run?.event?.approval ?? flow.approval
  if (approval.by !== flow.approval.by || approval.scope !== flow.approval.scope)
    return stop('批准已變更')
  const tracking = await resolve(approval.by, approval.scope)
  if (!tracking) return stop('批准已失效或儲存庫已封存')
  const current = await tracking.current(e.milestone, e.transition)
  if (current === 'expired') return stop('關閉事件已過期', true)
  if (current !== 'current') return stop('來源已失效')
  if (!run) {
    if (phase !== 'accept') throw Error('Missing dispatch')
    const runId = crypto.randomUUID()
    store.claim(key, receipt, runId)
    store.put(key, {
      id: runId,
      flow: definition(flow),
      generation: e.generation,
      actor: e.actor,
      event: { approval, id: e.event, transition: e.transition, at: e.at },
      preview: false,
      attempt: 1,
      started: now,
      ended: null,
      status: 'queued',
      result: null,
      failure: null,
      conclusion: null,
    })
    audit('trigger:milestone.closed', runId)
    return true
  }
  if (phase === 'start' && run.status === 'queued')
    store.put(key, { ...run, status: 'in_progress' })
  if (phase !== 'finish') return true
  if (run.status !== 'in_progress') throw Error('Invalid dispatch state')
  try {
    const result = await tracking.inspect(
      run.flow.milestone,
      run.flow.labels,
      true,
      run.flow.assignees,
    )
    store.put(key, { ...run, status: 'completed', ended: now, conclusion: 'success', result })
    audit('inspect:success', run.id)
    audit('track:' + result.outcome, run.id, result.number)
    audit('summary:' + result.outcome, run.id, result.number)
  } catch (error) {
    if (
      !(error instanceof Error) ||
      !['Ineligible assignee', 'Invalid source', 'Invalid tracking link'].includes(error.message)
    )
      throw error
    const reason =
      error.message === 'Ineligible assignee' ? '負責人已失去資格' : '來源或追蹤關聯失效'
    store.put(key, {
      ...run,
      status: 'completed',
      ended: now,
      conclusion: 'failure',
      failure: 'track',
      reason,
    })
    audit('failed:' + reason, run.id)
  }
  return false
}
